<?php

namespace App\Providers;

use Illuminate\Database\SQLiteConnection;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        if ($this->isVercel() && env('DB_CONNECTION', 'sqlite') === 'sqlite') {
            $bundledDb = database_path('database.sqlite');
            $tmpDb = '/tmp/database.sqlite';
            if (file_exists($bundledDb) && ! file_exists($tmpDb)) {
                @copy($bundledDb, $tmpDb);
                @chmod($tmpDb, 0666);
            }
            Config::set('database.connections.sqlite.database', $tmpDb);
        }
    }

    public function boot(): void
    {
        // Paksa semua URL aset (@vite, route, dll) menggunakan HTTPS di produksi/Vercel
        if ($this->isVercel() || config('app.env') === 'production') {
            URL::forceScheme('https');
        }

        if (config('database.default') === 'sqlite') {
            $mode = $this->isVercel() ? 'MEMORY' : 'WAL';
            try {
                if (DB::connection() instanceof SQLiteConnection) {
                    DB::statement("PRAGMA journal_mode = {$mode};");
                }
            } catch (\Throwable $e) {
                // Ignore during testing
            }
        }
    }

    private function isVercel(): bool
    {
        return (bool) ($_SERVER['VERCEL'] ?? env('VERCEL'));
    }
}
