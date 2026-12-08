<?php

namespace Tests\Feature;

use App\Models\Formation;
use App\Models\SavedTactic;
use App\Models\User;
use Database\Seeders\TacticalSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TacticApiTest extends TestCase
{
    use RefreshDatabase;

    private string $token = 'test-tactic-api-token';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(TacticalSeeder::class);
        config(['services.tactic_api.token' => $this->token]);
    }

    private function authHeaders(?string $token = null): array
    {
        return [
            'Authorization' => 'Bearer '.($token ?? $this->token),
        ];
    }

    public function test_master_data_is_accessible_cached_and_supports_etag(): void
    {
        $response = $this->get('/api/v1/master-data');

        $response->assertStatus(200)
            ->assertHeader('X-RateLimit-Limit', '60')
            ->assertHeader('ETag')
            ->assertJsonPath('success', true)
            ->assertJsonStructure([
                'data' => ['formations', 'playerRoles', 'tacticalZones', 'stylePresets'],
            ]);

        $this->assertStringContainsString('max-age=3600', (string) $response->headers->get('Cache-Control'));

        // Second request uses cache (0 SQL queries) and honors If-None-Match -> 304
        $etag = $response->headers->get('ETag');
        \Illuminate\Support\Facades\DB::enableQueryLog();
        \Illuminate\Support\Facades\DB::flushQueryLog();

        $notModified = $this->withHeaders(['If-None-Match' => $etag])
            ->get('/api/v1/master-data');

        $this->assertCount(0, \Illuminate\Support\Facades\DB::getQueryLog());
        \Illuminate\Support\Facades\DB::disableQueryLog();

        $notModified->assertStatus(304);
        $this->assertSame('', $notModified->getContent());
    }

    public function test_tactics_endpoints_require_auth_and_fail_closed_when_token_unset(): void
    {
        $this->get('/api/v1/tactics')->assertStatus(401);
        $this->post('/api/v1/tactics', [])->assertStatus(401);
        $this->post('/api/v1/tactics/batch-sync', [])->assertStatus(401);

        config(['services.tactic_api.token' => null]);
        $this->withHeaders($this->authHeaders('anything'))
            ->get('/api/v1/tactics')
            ->assertStatus(401);
    }

    public function test_crud_endpoints_bind_saved_tactic_and_return_404_when_missing(): void
    {
        $create = $this->withHeaders($this->authHeaders())->postJson('/api/v1/tactics', [
            'title' => 'Pressing 433',
            'note' => 'Catatan awal',
            'formation' => '433',
            'players' => [['id' => 0, 'posType' => 'GK', 'cx' => 230, 'cy' => 520]],
            'activeStyleId' => 'gegenpressing',
        ]);

        $create->assertStatus(201)->assertJsonPath('data.name', 'Pressing 433');
        $id = $create->json('data.id');
        $this->assertNotNull($id);

        // Show must return the stored tactic, not an empty model
        $this->withHeaders($this->authHeaders())
            ->get("/api/v1/tactics/{$id}")
            ->assertStatus(200)
            ->assertJsonPath('data.id', $id)
            ->assertJsonPath('data.name', 'Pressing 433')
            ->assertJsonPath('data.formation', '433');

        // Missing ID returns 404 JSON even without Accept: application/json
        $this->withHeaders($this->authHeaders())
            ->get('/api/v1/tactics/999999')
            ->assertStatus(404)
            ->assertHeader('Content-Type', 'application/json');

        // Update modifies existing row instead of creating a new one
        $this->withHeaders($this->authHeaders())
            ->putJson("/api/v1/tactics/{$id}", [
                'title' => 'Low Block 442',
                'note' => null,
                'formation' => '442',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.id', $id)
            ->assertJsonPath('data.name', 'Low Block 442')
            ->assertJsonPath('data.note', null)
            ->assertJsonPath('data.formation', '442');

        $this->assertDatabaseCount('saved_tactics', 1);
        $f442 = Formation::where('code', '442')->first();
        $this->assertDatabaseHas('saved_tactics', [
            'id' => $id,
            'title' => 'Low Block 442',
            'formation_id' => $f442->id,
            'formation_code' => '442',
        ]);

        // Delete actually removes the row
        $this->withHeaders($this->authHeaders())
            ->delete("/api/v1/tactics/{$id}")
            ->assertStatus(200);

        $this->assertDatabaseMissing('saved_tactics', ['id' => $id]);
    }

    public function test_ownership_prevents_cross_user_and_token_access_to_user_tactics(): void
    {
        $userA = User::factory()->create();
        $userB = User::factory()->create();

        $tacticA = SavedTactic::create([
            'user_id' => $userA->id,
            'title' => 'Rahasia Tim A',
            'formation_code' => '433',
            'custom_positions' => ['players' => [['id' => 0]]],
            'is_public' => false,
        ]);

        $this->actingAs($userB)
            ->getJson('/api/v1/tactics')
            ->assertStatus(200)
            ->assertJsonPath('count', 0);

        $this->actingAs($userB)->getJson("/api/v1/tactics/{$tacticA->id}")->assertStatus(403);
        $this->actingAs($userB)->putJson("/api/v1/tactics/{$tacticA->id}", ['title' => 'Hacked'])->assertStatus(403);
        $this->actingAs($userB)->deleteJson("/api/v1/tactics/{$tacticA->id}")->assertStatus(403);

        // App token without user also cannot access user-owned tactics
        $this->withHeaders($this->authHeaders())
            ->getJson("/api/v1/tactics/{$tacticA->id}")
            ->assertStatus(403);

        $this->actingAs($userB)
            ->postJson('/api/v1/tactics/batch-sync', [
                'mutations' => [
                    [
                        'action' => 'delete',
                        'client_uuid' => 'uuid-del-a',
                        'server_id' => $tacticA->id,
                        'timestamp' => now()->getTimestampMs() + 10000,
                    ],
                ],
            ])
            ->assertStatus(200)
            ->assertJsonPath('synced.0.status', 'forbidden');

        $this->assertDatabaseHas('saved_tactics', ['id' => $tacticA->id]);
    }

    public function test_validation_returns_json_even_when_accept_header_is_html(): void
    {
        $response = $this->withHeaders(array_merge($this->authHeaders(), [
            'Accept' => 'text/html',
        ]))->post('/api/v1/tactics', [
            'title' => '',
            'formation' => '433',
        ]);

        $response->assertStatus(422)
            ->assertHeader('Content-Type', 'application/json')
            ->assertJsonStructure(['message', 'errors' => ['title']]);
    }

    public function test_index_updated_after_validates_input_and_includes_same_second_updates(): void
    {
        $this->withHeaders($this->authHeaders())
            ->get('/api/v1/tactics?updated_after=2026-10-15T10:00:00Z')
            ->assertStatus(422);

        $t1 = SavedTactic::create([
            'title' => 'Taktik 1',
            'formation_code' => '433',
            'custom_positions' => ['players' => []],
        ]);
        $t2 = SavedTactic::create([
            'title' => 'Taktik 2',
            'formation_code' => '442',
            'custom_positions' => ['players' => []],
        ]);
        $t2->updated_at = $t1->updated_at;
        $t2->saveQuietly();

        // Empty updated_after returns all tactics
        $this->withHeaders($this->authHeaders())
            ->get('/api/v1/tactics?updated_after=')
            ->assertStatus(200)
            ->assertJsonPath('count', 2);

        $cursorMs = $t1->updated_at->getTimestampMs();
        $this->withHeaders($this->authHeaders())
            ->get("/api/v1/tactics?updated_after={$cursorMs}")
            ->assertStatus(200)
            ->assertJsonPath('count', 2);
    }

    public function test_batch_sync_idempotency_update_conflict_and_delete(): void
    {
        $nowMs = now()->getTimestampMs() + 5000;

        // 1. Insert with duplicate client_uuid in same batch + retry
        $payload = [
            'mutations' => [
                [
                    'action' => 'insert',
                    'client_uuid' => 'client-uuid-1',
                    'timestamp' => $nowMs,
                    'payload' => [
                        'title' => 'Offline Tactic',
                        'note' => 'Awal',
                        'formation' => '433',
                        'players' => [['id' => 0]],
                        'activeStyleId' => 'tiki_taka',
                    ],
                ],
                [
                    'action' => 'insert',
                    'client_uuid' => 'client-uuid-1',
                    'timestamp' => $nowMs,
                    'payload' => [
                        'title' => 'Offline Tactic',
                        'formation' => '433',
                        'players' => [['id' => 0]],
                    ],
                ],
            ],
        ];

        $first = $this->withHeaders($this->authHeaders())->postJson('/api/v1/tactics/batch-sync', $payload);
        $first->assertStatus(200);
        $serverId = $first->json('synced.0.server_id');
        $this->assertSame($serverId, $first->json('synced.1.server_id'));
        $this->assertDatabaseCount('saved_tactics', 1);

        // Retry after network drop
        $retry = $this->withHeaders($this->authHeaders())->postJson('/api/v1/tactics/batch-sync', [
            'mutations' => [$payload['mutations'][0]],
        ]);
        $retry->assertStatus(200)->assertJsonPath('synced.0.server_id', $serverId);
        $this->assertDatabaseCount('saved_tactics', 1);

        // 2. Stale update returns conflict without modifying DB
        $stale = $this->withHeaders($this->authHeaders())->postJson('/api/v1/tactics/batch-sync', [
            'mutations' => [
                [
                    'action' => 'update',
                    'client_uuid' => 'client-uuid-stale',
                    'server_id' => $serverId,
                    'timestamp' => 1000,
                    'payload' => ['title' => 'Stale Overwrite'],
                ],
            ],
        ]);
        $stale->assertStatus(200)->assertJsonPath('synced.0.status', 'conflict');
        $this->assertDatabaseHas('saved_tactics', ['id' => $serverId, 'title' => 'Offline Tactic']);

        // 3. Valid update updates formation_id, clears note and activeStyleId
        $f442 = Formation::where('code', '442')->first();
        $update = $this->withHeaders($this->authHeaders())->postJson('/api/v1/tactics/batch-sync', [
            'mutations' => [
                [
                    'action' => 'update',
                    'client_uuid' => 'client-uuid-upd',
                    'server_id' => $serverId,
                    'timestamp' => now()->getTimestampMs() + 5000,
                    'payload' => [
                        'title' => 'Updated Online',
                        'note' => null,
                        'formation' => '442',
                        'activeStyleId' => null,
                    ],
                ],
            ],
        ]);
        $update->assertStatus(200)->assertJsonPath('synced.0.status', 'updated');
        $this->assertDatabaseHas('saved_tactics', [
            'id' => $serverId,
            'title' => 'Updated Online',
            'note' => null,
            'formation_id' => $f442->id,
            'formation_code' => '442',
            'active_style_id' => null,
        ]);

        // 4. Delete existing & missing ID
        $del = $this->withHeaders($this->authHeaders())->postJson('/api/v1/tactics/batch-sync', [
            'mutations' => [
                [
                    'action' => 'delete',
                    'client_uuid' => 'client-uuid-del',
                    'server_id' => $serverId,
                    'timestamp' => now()->getTimestampMs() + 10000,
                ],
                [
                    'action' => 'update',
                    'client_uuid' => 'client-uuid-missing',
                    'server_id' => 999999,
                    'timestamp' => now()->getTimestampMs() + 10000,
                ],
            ],
        ]);
        $del->assertStatus(200)
            ->assertJsonPath('synced.0.status', 'deleted')
            ->assertJsonPath('synced.1.status', 'not_found');
        $this->assertDatabaseMissing('saved_tactics', ['id' => $serverId]);

        // 5. Empty mutations returns 200
        $this->withHeaders($this->authHeaders())
            ->postJson('/api/v1/tactics/batch-sync', ['mutations' => []])
            ->assertStatus(200)
            ->assertJsonPath('synced', []);
    }

    public function test_batch_sync_validates_nested_payload_and_server_id(): void
    {
        // Corrupt players type
        $this->withHeaders($this->authHeaders())
            ->postJson('/api/v1/tactics/batch-sync', [
                'mutations' => [
                    [
                        'action' => 'insert',
                        'client_uuid' => 'u1',
                        'timestamp' => 1000,
                        'payload' => ['players' => 'corrupt'],
                    ],
                ],
            ])
            ->assertStatus(422)
            ->assertJsonStructure(['errors' => ['mutations.0.payload.players']]);

        // Missing server_id for update
        $this->withHeaders($this->authHeaders())
            ->postJson('/api/v1/tactics/batch-sync', [
                'mutations' => [
                    [
                        'action' => 'update',
                        'client_uuid' => 'u2',
                        'timestamp' => 1000,
                        'payload' => ['title' => 'X'],
                    ],
                ],
            ])
            ->assertStatus(422)
            ->assertJsonStructure(['errors' => ['mutations.0.server_id']]);

        // Null server_id for delete
        $this->withHeaders($this->authHeaders())
            ->postJson('/api/v1/tactics/batch-sync', [
                'mutations' => [
                    [
                        'action' => 'delete',
                        'client_uuid' => 'u3',
                        'server_id' => null,
                        'timestamp' => 1000,
                    ],
                ],
            ])
            ->assertStatus(422)
            ->assertJsonStructure(['errors' => ['mutations.0.server_id']]);

        // Exceeding 100 mutations limit
        $tooMany = array_fill(0, 101, [
            'action' => 'insert',
            'client_uuid' => 'u-many',
            'timestamp' => 1000,
        ]);
        $this->withHeaders($this->authHeaders())
            ->postJson('/api/v1/tactics/batch-sync', ['mutations' => $tooMany])
            ->assertStatus(422)
            ->assertJsonStructure(['errors' => ['mutations']]);
    }

    public function test_batch_sync_rolls_back_and_hides_internal_errors_on_failure(): void
    {
        SavedTactic::creating(function (SavedTactic $tactic) {
            if ($tactic->title === 'Will Fail') {
                throw new \RuntimeException('SQLSTATE[HY000]: secret_internal_path /tmp/db');
            }
        });

        try {
            $response = $this->withHeaders($this->authHeaders())
                ->postJson('/api/v1/tactics/batch-sync', [
                    'mutations' => [
                        [
                            'action' => 'insert',
                            'client_uuid' => 'u-ok-before-fail',
                            'timestamp' => 1000,
                            'payload' => ['title' => 'First Valid'],
                        ],
                        [
                            'action' => 'insert',
                            'client_uuid' => 'u-fail',
                            'timestamp' => 1000,
                            'payload' => ['title' => 'Will Fail'],
                        ],
                    ],
                ]);
        } finally {
            SavedTactic::flushEventListeners();
        }

        $response->assertStatus(500)
            ->assertJson([
                'success' => false,
                'message' => 'Gagal memproses sinkronisasi batch.',
            ]);
        $this->assertStringNotContainsString('secret_internal_path', $response->getContent());
        $this->assertDatabaseCount('saved_tactics', 0);
    }

    public function test_cloud_writes_return_503_on_ephemeral_tmp_sqlite(): void
    {
        $tactic = SavedTactic::create([
            'title' => 'Existing',
            'formation_code' => '433',
            'custom_positions' => ['players' => []],
        ]);

        config(['database.connections.sqlite.database' => '/tmp/database.sqlite']);

        // Read-only master-data still works
        $this->get('/api/v1/master-data')->assertStatus(200);

        $this->withHeaders($this->authHeaders())
            ->postJson('/api/v1/tactics', [
                'title' => 'Should Fail',
                'formation' => '433',
                'players' => [['id' => 0]],
            ])
            ->assertStatus(503);

        $this->withHeaders($this->authHeaders())
            ->putJson("/api/v1/tactics/{$tactic->id}", ['title' => 'Fail'])
            ->assertStatus(503);

        $this->withHeaders($this->authHeaders())
            ->deleteJson("/api/v1/tactics/{$tactic->id}")
            ->assertStatus(503);

        $this->withHeaders($this->authHeaders())
            ->postJson('/api/v1/tactics/batch-sync', ['mutations' => []])
            ->assertStatus(503);
    }

    public function test_index_paginates_results_and_rejects_invalid_per_page(): void
    {
        foreach (range(1, 5) as $i) {
            SavedTactic::create([
                'title' => "Taktik {$i}",
                'formation_code' => '433',
                'custom_positions' => ['players' => []],
            ]);
        }

        $page1 = $this->withHeaders($this->authHeaders())
            ->getJson('/api/v1/tactics?per_page=2&page=1');

        $page1->assertStatus(200)
            ->assertJsonPath('count', 2)
            ->assertJsonPath('meta.current_page', 1)
            ->assertJsonPath('meta.last_page', 3)
            ->assertJsonPath('meta.per_page', 2)
            ->assertJsonPath('meta.total', 5);

        $page3 = $this->withHeaders($this->authHeaders())
            ->getJson('/api/v1/tactics?per_page=2&page=3');

        $page3->assertStatus(200)
            ->assertJsonPath('count', 1)
            ->assertJsonPath('meta.current_page', 3);

        $this->withHeaders($this->authHeaders())
            ->getJson('/api/v1/tactics?per_page=101')
            ->assertStatus(422);
    }

    public function test_batch_sync_preloads_formations_and_tactics_without_n_plus_one(): void
    {
        $existing = SavedTactic::create([
            'title' => 'Tactic To Delete',
            'formation_code' => '433',
            'custom_positions' => ['players' => []],
        ]);

        $mutations = [];
        foreach (range(1, 5) as $i) {
            $mutations[] = [
                'action' => 'insert',
                'client_uuid' => "preload-uuid-{$i}",
                'timestamp' => now()->getTimestampMs() + 5000,
                'payload' => ['title' => "Batch {$i}", 'formation' => $i % 2 === 0 ? '442' : '433'],
            ];
        }
        $mutations[] = [
            'action' => 'delete',
            'client_uuid' => 'preload-del',
            'server_id' => $existing->id,
            'timestamp' => now()->getTimestampMs() + 5000,
        ];
        // Subsequent update on the deleted server_id in the same batch must report not_found
        $mutations[] = [
            'action' => 'update',
            'client_uuid' => 'preload-upd-after-del',
            'server_id' => $existing->id,
            'timestamp' => now()->getTimestampMs() + 6000,
            'payload' => ['title' => 'Should Not Resurrect'],
        ];

        \Illuminate\Support\Facades\DB::enableQueryLog();
        \Illuminate\Support\Facades\DB::flushQueryLog();

        $res = $this->withHeaders($this->authHeaders())
            ->postJson('/api/v1/tactics/batch-sync', ['mutations' => $mutations]);

        $queries = \Illuminate\Support\Facades\DB::getQueryLog();
        \Illuminate\Support\Facades\DB::disableQueryLog();

        $res->assertStatus(200)
            ->assertJsonPath('synced.5.status', 'deleted')
            ->assertJsonPath('synced.6.status', 'not_found');

        $formationSelects = array_filter($queries, fn ($q) => str_contains($q['query'], 'from "formations"'));
        $this->assertCount(1, $formationSelects);
    }

    public function test_update_clears_nullable_arrays_when_explicit_null_is_sent(): void
    {
        $tactic = SavedTactic::create([
            'title' => 'With Extras',
            'formation_code' => '433',
            'custom_positions' => [
                'players' => [['id' => 0]],
                'enemies' => [['id' => 99]],
            ],
            'assigned_roles' => [0 => 'sweeper_keeper'],
            'annotations' => [['tool' => 'pen']],
            'active_zones' => ['zone' => false, 'pass' => true],
            'scenario_layers' => [['id' => '1']],
        ]);

        // Omitting optional arrays preserves them; sending null clears them
        $res = $this->withHeaders($this->authHeaders())
            ->putJson("/api/v1/tactics/{$tactic->id}", [
                'enemies' => null,
                'assignedRoles' => null,
                'annotations' => null,
                'overlays' => null,
                'scenarioLayers' => null,
            ]);

        $res->assertStatus(200)
            ->assertJsonPath('data.players', [['id' => 0]])
            ->assertJsonPath('data.enemies', [])
            ->assertJsonPath('data.assignedRoles', [])
            ->assertJsonPath('data.annotations', [])
            ->assertJsonPath('data.overlays', ['zone' => true, 'pass' => false])
            ->assertJsonPath('data.scenarioLayers', []);
    }
}
