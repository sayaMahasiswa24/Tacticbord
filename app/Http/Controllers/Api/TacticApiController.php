<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Formation;
use App\Models\SavedTactic;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class TacticApiController extends Controller
{
    /**
     * Retrieve all cached master data required to initialize the native client.
     */
    public function masterData(Request $request): JsonResponse
    {
        $response = response()->json([
            'success' => true,
            'data' => $this->loadMasterData(),
        ])->header('Cache-Control', 'public, max-age=3600');

        $response->setEtag(sha1((string) $response->getContent()));
        $response->isNotModified($request);

        return $response;
    }

    /**
     * List tactics for the authenticated caller with pagination and incremental sync filter.
     */
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'updated_after' => 'nullable|integer|min:0',
            'per_page' => 'nullable|integer|min:1|max:100',
        ]);

        $query = $this->scopedTacticsQuery($request);

        if (isset($validated['updated_after'])) {
            $date = Carbon::createFromTimestampMs((int) $validated['updated_after'], config('app.timezone'))
                ->toDateTimeString();
            $query->where('updated_at', '>=', $date);
        }

        $perPage = (int) ($validated['per_page'] ?? 50);
        $paginator = $query->latest('updated_at')->paginate($perPage);
        $tactics = $paginator->getCollection()->map(fn (SavedTactic $st) => $st->toBoardArray())->values();

        return response()->json([
            'success' => true,
            'count' => $tactics->count(),
            'data' => $tactics,
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    /**
     * Store a single tactic from native client.
     */
    public function store(Request $request): JsonResponse
    {
        if ($blocked = $this->ensurePersistentStorage()) {
            return $blocked;
        }

        $validated = $request->validate(SavedTactic::boardValidationRules());

        $tactic = new SavedTactic([
            'user_id' => $request->user()?->id,
            'is_public' => $request->user() === null,
        ]);
        $tactic->fillBoardAttributes($validated)->save();

        return response()->json([
            'success' => true,
            'message' => 'Taktik berhasil disimpan.',
            'data' => $tactic->toBoardArray(),
        ], 201);
    }

    /**
     * Show a specific tactic.
     */
    public function show(Request $request, SavedTactic $savedTactic): JsonResponse
    {
        if (! $this->canAccessTactic($request, $savedTactic)) {
            return response()->json(['success' => false, 'message' => 'Forbidden.'], 403);
        }

        return response()->json([
            'success' => true,
            'data' => $savedTactic->toBoardArray(),
        ]);
    }

    /**
     * Update an existing tactic.
     */
    public function update(Request $request, SavedTactic $savedTactic): JsonResponse
    {
        if ($blocked = $this->ensurePersistentStorage()) {
            return $blocked;
        }

        if (! $this->canAccessTactic($request, $savedTactic)) {
            return response()->json(['success' => false, 'message' => 'Forbidden.'], 403);
        }

        $validated = $request->validate(SavedTactic::boardValidationRules(partial: true));

        $savedTactic->fillBoardAttributes($validated)->save();

        return response()->json([
            'success' => true,
            'message' => 'Taktik berhasil diperbarui.',
            'data' => $savedTactic->toBoardArray(),
        ]);
    }

    /**
     * Delete a tactic.
     */
    public function destroy(Request $request, SavedTactic $savedTactic): JsonResponse
    {
        if ($blocked = $this->ensurePersistentStorage()) {
            return $blocked;
        }

        if (! $this->canAccessTactic($request, $savedTactic)) {
            return response()->json(['success' => false, 'message' => 'Forbidden.'], 403);
        }

        $savedTactic->delete();

        return response()->json([
            'success' => true,
            'message' => 'Taktik berhasil dihapus dari cloud.',
        ]);
    }

    /**
     * Batch synchronization for offline-first native clients.
     */
    public function batchSync(Request $request): JsonResponse
    {
        if ($blocked = $this->ensurePersistentStorage()) {
            return $blocked;
        }

        $validated = $request->validate([
            'mutations' => 'present|array|max:100',
            'mutations.*.action' => 'required|in:insert,update,delete',
            'mutations.*.client_uuid' => 'required|string|max:100',
            'mutations.*.server_id' => 'required_if:mutations.*.action,update,delete|nullable|integer|min:1',
            'mutations.*.payload' => 'nullable|array',
            'mutations.*.payload.title' => 'nullable|string|max:255',
            'mutations.*.payload.note' => 'nullable|string|max:1000',
            'mutations.*.payload.formation' => 'nullable|string|max:50',
            'mutations.*.payload.players' => 'nullable|array',
            'mutations.*.payload.enemies' => 'nullable|array',
            'mutations.*.payload.assignedRoles' => 'nullable|array',
            'mutations.*.payload.activeStyleId' => 'nullable|string|max:100',
            'mutations.*.payload.annotations' => 'nullable|array',
            'mutations.*.payload.overlays' => 'nullable|array',
            'mutations.*.payload.scenarioLayers' => 'nullable|array',
            'mutations.*.timestamp' => 'required|numeric|min:0',
        ]);

        $mutations = $validated['mutations'];
        $results = [];

        DB::beginTransaction();
        try {
            $formationCodes = collect($mutations)
                ->pluck('payload.formation')
                ->filter()
                ->push('433')
                ->unique()
                ->all();
            $formationsByCode = Formation::whereIn('code', $formationCodes)->pluck('id', 'code')->all();

            $insertUuids = collect($mutations)
                ->where('action', 'insert')
                ->pluck('client_uuid')
                ->unique()
                ->all();
            $tacticsByUuid = $insertUuids !== []
                ? SavedTactic::whereIn('client_uuid', $insertUuids)->get()->keyBy('client_uuid')
                : collect();

            $targetIds = collect($mutations)
                ->whereIn('action', ['update', 'delete'])
                ->pluck('server_id')
                ->filter()
                ->unique()
                ->all();
            $tacticsById = $targetIds !== []
                ? SavedTactic::whereIn('id', $targetIds)->get()->keyBy('id')
                : collect();

            foreach ($mutations as $mutation) {
                $action = $mutation['action'];
                $clientUuid = $mutation['client_uuid'];
                $serverId = $mutation['server_id'] ?? null;
                $payload = $mutation['payload'] ?? [];
                $clientTs = (int) $mutation['timestamp'];

                if ($action === 'insert') {
                    $existing = $tacticsByUuid->get($clientUuid);
                    if ($existing) {
                        $results[] = $this->canAccessTactic($request, $existing)
                            ? [
                                'client_uuid' => $clientUuid,
                                'server_id' => $existing->id,
                                'status' => 'inserted',
                                'updated_at' => $existing->updated_at?->getTimestampMs(),
                            ]
                            : [
                                'client_uuid' => $clientUuid,
                                'status' => 'conflict',
                            ];
                        continue;
                    }

                    $tactic = new SavedTactic([
                        'user_id' => $request->user()?->id,
                        'client_uuid' => $clientUuid,
                        'is_public' => $request->user() === null,
                    ]);
                    $tactic->fillBoardAttributes([
                        'title' => $payload['title'] ?? 'Untitled Tactic',
                        'note' => $payload['note'] ?? null,
                        'formation' => $payload['formation'] ?? '433',
                        'players' => $payload['players'] ?? [],
                        'enemies' => $payload['enemies'] ?? [],
                        'assignedRoles' => $payload['assignedRoles'] ?? [],
                        'activeStyleId' => $payload['activeStyleId'] ?? null,
                        'annotations' => $payload['annotations'] ?? [],
                        'overlays' => $payload['overlays'] ?? ['zone' => true, 'pass' => false],
                        'scenarioLayers' => $payload['scenarioLayers'] ?? [],
                    ], $formationsByCode)->save();

                    $tacticsByUuid->put($clientUuid, $tactic);
                    $tacticsById->put($tactic->id, $tactic);

                    $results[] = [
                        'client_uuid' => $clientUuid,
                        'server_id' => $tactic->id,
                        'status' => 'inserted',
                        'updated_at' => $tactic->updated_at?->getTimestampMs(),
                    ];
                    continue;
                }

                $tactic = $serverId ? $tacticsById->get($serverId) : null;
                if (! $tactic) {
                    $results[] = [
                        'client_uuid' => $clientUuid,
                        'server_id' => $serverId,
                        'status' => 'not_found',
                    ];
                    continue;
                }

                if (! $this->canAccessTactic($request, $tactic)) {
                    $results[] = [
                        'client_uuid' => $clientUuid,
                        'server_id' => $serverId,
                        'status' => 'forbidden',
                    ];
                    continue;
                }

                $serverUpdatedMs = $tactic->updated_at?->getTimestampMs() ?? 0;
                if ($clientTs < $serverUpdatedMs) {
                    $results[] = [
                        'client_uuid' => $clientUuid,
                        'server_id' => $tactic->id,
                        'status' => 'conflict',
                        'updated_at' => $serverUpdatedMs,
                    ];
                    continue;
                }

                if ($action === 'update') {
                    $tactic->fillBoardAttributes($payload, $formationsByCode)->save();

                    $results[] = [
                        'client_uuid' => $clientUuid,
                        'server_id' => $tactic->id,
                        'status' => 'updated',
                        'updated_at' => $tactic->updated_at?->getTimestampMs(),
                    ];
                } elseif ($action === 'delete') {
                    $tactic->delete();
                    $tacticsById->forget($serverId);

                    $results[] = [
                        'client_uuid' => $clientUuid,
                        'server_id' => $serverId,
                        'status' => 'deleted',
                    ];
                }
            }

            DB::commit();

            return response()->json([
                'success' => true,
                'message' => 'Sinkronisasi batch berhasil diproses.',
                'synced' => $results,
            ]);
        } catch (\Throwable $e) {
            DB::rollBack();
            Log::error('Tactic batch sync failed', ['exception' => $e]);

            return response()->json([
                'success' => false,
                'message' => 'Gagal memproses sinkronisasi batch.',
            ], 500);
        }
    }

    /**
     * Reject cloud write operations when SQLite runs in ephemeral serverless /tmp storage.
     */
    private function ensurePersistentStorage(): ?JsonResponse
    {
        if (config('database.default') !== 'sqlite') {
            return null;
        }

        $dbPath = (string) config('database.connections.sqlite.database');
        $isVercel = (bool) ($_SERVER['VERCEL'] ?? env('VERCEL'));

        if ($isVercel || str_starts_with($dbPath, '/tmp/')) {
            return response()->json([
                'success' => false,
                'message' => 'Cloud sync dinonaktifkan pada storage sementara (/tmp). Gunakan database persisten.',
            ], 503);
        }

        return null;
    }

    /**
     * Scope tactic queries to the authenticated user or unowned shared records.
     */
    private function scopedTacticsQuery(Request $request): Builder
    {
        $userId = $request->user()?->id;

        return $userId
            ? SavedTactic::where('user_id', $userId)
            : SavedTactic::whereNull('user_id');
    }

    /**
     * Verify whether the caller may read or mutate the given tactic.
     */
    private function canAccessTactic(Request $request, SavedTactic $tactic): bool
    {
        $userId = $request->user()?->id;

        return $userId ? $tactic->user_id === $userId : $tactic->user_id === null;
    }
}
