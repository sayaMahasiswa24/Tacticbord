<?php

use App\Http\Controllers\Api\TacticApiController;
use App\Http\Controllers\HealthCheckController;
use App\Http\Middleware\AuthenticateTacticApi;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes for Tacticboard Native Client
|--------------------------------------------------------------------------
|
| These routes are loaded by the RouteServiceProvider and are prefixed
| with '/api'. They provide JSON endpoints for Tauri/Rust native desktop
| and tablet clients as well as the offline-to-online sync engine.
|
*/

Route::get('/health', HealthCheckController::class)->name('health');

Route::prefix('v1')->group(function () {
    // 1. Master Data for Native Client Bootstrap (public static reference data)
    Route::get('/master-data', [TacticApiController::class, 'masterData'])->name('api.v1.master-data');

    Route::middleware(AuthenticateTacticApi::class)->group(function () {
        // 2. Offline-First Batch Synchronization
        Route::post('/tactics/batch-sync', [TacticApiController::class, 'batchSync'])->name('api.v1.tactics.batch-sync');

        // 3. Tactics CRUD REST API
        Route::apiResource('tactics', TacticApiController::class)
            ->parameters(['tactics' => 'savedTactic'])
            ->names([
                'index' => 'api.v1.tactics.index',
                'store' => 'api.v1.tactics.store',
                'show' => 'api.v1.tactics.show',
                'update' => 'api.v1.tactics.update',
                'destroy' => 'api.v1.tactics.destroy',
            ]);
    });
});

