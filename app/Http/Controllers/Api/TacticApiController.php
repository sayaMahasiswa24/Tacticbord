<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Formation;
use App\Models\PlayerRole;
use App\Models\SavedTactic;
use App\Models\StylePreset;
use App\Models\TacticalZone;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class TacticApiController extends Controller
{
    /**
     * Retrieve all master data required to initialize or cache in the native client.
     */
    public function masterData(): JsonResponse
    {
        $formations = Formation::orderBy('display_order')->get()->mapWithKeys(function ($f) {
            return [
                $f->code => [
                    'id' => $f->id,
                    'code' => $f->code,
                    'name' => $f->name,
                    'description' => $f->description,
                    'players' => $f->default_positions ?? [],
                ],
            ];
        });

        $playerRoles = PlayerRole::all()->mapWithKeys(function ($r) {
            return [
                $r->code => [
                    'id' => $r->code,
                    'name' => $r->name,
                    'category' => $r->category,
                    'posType' => $r->attributes['posType'] ?? '',
                    'short' => $r->attributes['short'] ?? '',
                    'side' => $r->attributes['side'] ?? 'center',
                    'desc' => $r->description,
                    'width' => $r->movement_vectors['width'] ?? 0.5,
                    'depth' => $r->movement_vectors['depth'] ?? 0.5,
                    'attackingRun' => $r->movement_vectors['attackingRun'] ?? false,
                    'dropsDeep' => $r->movement_vectors['dropsDeep'] ?? false,
                    'overlap' => $r->movement_vectors['overlap'] ?? 'none',
                    'pressing' => $r->attributes['pressing'] ?? 'hold',
                    'fillsSpace' => $r->attributes['fillsSpace'] ?? false,
                    'attackSP' => $r->attributes['attackSP'] ?? false,
                    'defendSP' => $r->attributes['defendSP'] ?? 'stay_back',
                ],
            ];
        });

        $tacticalZones = TacticalZone::all()->map(function ($z) {
            return [
                'id' => $z->id,
                'key' => $z->zone_key,
                'name' => $z->name,
                'zone_type' => $z->zone_type,
                'coordinates' => $z->coordinates,
                'color_hex' => $z->color_hex,
                'description' => $z->description,
            ];
        });

        $stylePresets = StylePreset::orderBy('display_order')->get()->mapWithKeys(function ($sp) {
            return [
                $sp->code => [
                    'id' => $sp->id,
                    'style_id' => $sp->code,
                    'name' => $sp->name,
                    'emoji' => $sp->emoji,
                    'formation' => $sp->formation_code,
                    'description' => $sp->description,
                    'parameters' => $sp->parameters,
                    'roles' => $sp->roles,
                ],
            ];
        });

        return response()->json([
            'success' => true,
            'data' => [
                'formations' => $formations,
                'playerRoles' => $playerRoles,
                'tacticalZones' => $tacticalZones,
                'stylePresets' => $stylePresets,
            ],
        ]);
    }

    /**
     * List all tactics for the authenticated caller (with optional incremental sync filter).
     */
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'updated_after' => 'nullable|integer|min:0',
        ]);

        $query = $this->scopedTacticsQuery($request);

        if (isset($validated['updated_after'])) {
            $date = Carbon::createFromTimestampMs((int) $validated['updated_after'], config('app.timezone'))
                ->toDateTimeString();
            $query->where('updated_at', '>=', $date);
        }

        $tactics = $query->latest('updated_at')->get()->map(function (SavedTactic $st) {
            return $this->formatTactic($st);
        });

        return response()->json([
            'success' => true,
            'count' => $tactics->count(),
            'data' => $tactics,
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

        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'note' => 'nullable|string|max:1000',
            'formation' => 'required|string|max:50',
            'players' => 'required|array',
            'enemies' => 'nullable|array',
            'assignedRoles' => 'nullable|array',
            'activeStyleId' => 'nullable|string|max:100',
            'annotations' => 'nullable|array',
            'overlays' => 'nullable|array',
            'scenarioLayers' => 'nullable|array',
        ]);

        $formationModel = Formation::where('code', $validated['formation'])->first();

        $tactic = SavedTactic::create([
            'user_id' => $request->user()?->id,
            'title' => $validated['title'],
            'note' => $validated['note'] ?? null,
            'formation_id' => $formationModel?->id,
            'formation_code' => $validated['formation'],
            'custom_positions' => [
                'players' => $validated['players'],
                'enemies' => $validated['enemies'] ?? [],
            ],
            'assigned_roles' => $validated['assignedRoles'] ?? [],
            'active_style_id' => $validated['activeStyleId'] ?? null,
            'annotations' => $validated['annotations'] ?? [],
            'active_zones' => $validated['overlays'] ?? ['zone' => true, 'pass' => false],
            'scenario_layers' => $validated['scenarioLayers'] ?? [],
            'is_public' => $request->user() === null,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Taktik berhasil disimpan.',
            'data' => $this->formatTactic($tactic),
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
            'data' => $this->formatTactic($savedTactic),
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

        $validated = $request->validate([
            'title' => 'sometimes|required|string|max:255',
            'note' => 'nullable|string|max:1000',
            'formation' => 'sometimes|required|string|max:50',
            'players' => 'sometimes|required|array',
            'enemies' => 'nullable|array',
            'assignedRoles' => 'nullable|array',
            'activeStyleId' => 'nullable|string|max:100',
            'annotations' => 'nullable|array',
            'overlays' => 'nullable|array',
            'scenarioLayers' => 'nullable|array',
        ]);

        $this->applyTacticAttributes($savedTactic, $validated);
        $savedTactic->save();

        return response()->json([
            'success' => true,
            'message' => 'Taktik berhasil diperbarui.',
            'data' => $this->formatTactic($savedTactic),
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
            foreach ($mutations as $mutation) {
                $action = $mutation['action'];
                $clientUuid = $mutation['client_uuid'];
                $serverId = $mutation['server_id'] ?? null;
                $payload = $mutation['payload'] ?? [];
                $clientTs = (int) $mutation['timestamp'];

                if ($action === 'insert') {
                    $existing = SavedTactic::where('client_uuid', $clientUuid)->first();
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

                    $formationCode = $payload['formation'] ?? '433';
                    $formationModel = Formation::where('code', $formationCode)->first();

                    $tactic = SavedTactic::create([
                        'user_id' => $request->user()?->id,
                        'client_uuid' => $clientUuid,
                        'title' => $payload['title'] ?? 'Untitled Tactic',
                        'note' => $payload['note'] ?? null,
                        'formation_id' => $formationModel?->id,
                        'formation_code' => $formationCode,
                        'custom_positions' => [
                            'players' => $payload['players'] ?? [],
                            'enemies' => $payload['enemies'] ?? [],
                        ],
                        'assigned_roles' => $payload['assignedRoles'] ?? [],
                        'active_style_id' => $payload['activeStyleId'] ?? null,
                        'annotations' => $payload['annotations'] ?? [],
                        'active_zones' => $payload['overlays'] ?? ['zone' => true, 'pass' => false],
                        'scenario_layers' => $payload['scenarioLayers'] ?? [],
                        'is_public' => $request->user() === null,
                    ]);

                    $results[] = [
                        'client_uuid' => $clientUuid,
                        'server_id' => $tactic->id,
                        'status' => 'inserted',
                        'updated_at' => $tactic->updated_at?->getTimestampMs(),
                    ];
                    continue;
                }

                $tactic = $serverId ? SavedTactic::find($serverId) : null;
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
                    $this->applyTacticAttributes($tactic, $payload);
                    $tactic->save();

                    $results[] = [
                        'client_uuid' => $clientUuid,
                        'server_id' => $tactic->id,
                        'status' => 'updated',
                        'updated_at' => $tactic->updated_at?->getTimestampMs(),
                    ];
                } elseif ($action === 'delete') {
                    $tactic->delete();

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

    /**
     * Apply partial or full board attributes onto a SavedTactic instance.
     */
    private function applyTacticAttributes(SavedTactic $tactic, array $data): void
    {
        if (array_key_exists('formation', $data) && $data['formation'] !== null) {
            $formationModel = Formation::where('code', $data['formation'])->first();
            $tactic->formation_id = $formationModel?->id;
            $tactic->formation_code = $data['formation'];
        }

        if (array_key_exists('title', $data) && $data['title'] !== null) {
            $tactic->title = $data['title'];
        }

        if (array_key_exists('note', $data)) {
            $tactic->note = $data['note'];
        }

        if (array_key_exists('players', $data) || array_key_exists('enemies', $data)) {
            $tactic->custom_positions = [
                'players' => $data['players'] ?? ($tactic->custom_positions['players'] ?? []),
                'enemies' => $data['enemies'] ?? ($tactic->custom_positions['enemies'] ?? []),
            ];
        }

        if (array_key_exists('assignedRoles', $data)) {
            $tactic->assigned_roles = $data['assignedRoles'] ?? [];
        }

        if (array_key_exists('activeStyleId', $data)) {
            $tactic->active_style_id = $data['activeStyleId'];
        }

        if (array_key_exists('annotations', $data)) {
            $tactic->annotations = $data['annotations'] ?? [];
        }

        if (array_key_exists('overlays', $data)) {
            $tactic->active_zones = $data['overlays'] ?? ['zone' => true, 'pass' => false];
        }

        if (array_key_exists('scenarioLayers', $data)) {
            $tactic->scenario_layers = $data['scenarioLayers'] ?? [];
        }
    }

    /**
     * Helper to format consistent tactic JSON structure.
     */
    private function formatTactic(SavedTactic $st): array
    {
        return [
            'id' => $st->id,
            'name' => $st->title,
            'note' => $st->note,
            'formation' => $st->formation_code,
            'players' => $st->custom_positions['players'] ?? $st->custom_positions ?? [],
            'enemies' => $st->custom_positions['enemies'] ?? [],
            'assignedRoles' => $st->assigned_roles ?? [],
            'activeStyleId' => $st->active_style_id,
            'annotations' => $st->annotations ?? [],
            'overlays' => $st->active_zones ?? ['zone' => true, 'pass' => false],
            'scenarioLayers' => $st->scenario_layers ?? [],
            'savedAt' => $st->created_at?->getTimestampMs(),
            'updatedAt' => $st->updated_at?->getTimestampMs(),
        ];
    }
}
