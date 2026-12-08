import { defineConfig } from 'vite';
import laravel from 'laravel-vite-plugin';
import react from '@vitejs/plugin-react';
import path from 'path';

const isTest = process.env.NODE_ENV === 'test' || !!process.env.VITEST;

export default defineConfig({
    plugins: [
        !isTest && laravel({
            input: [
                'resources/css/index.css',
                'resources/css/app.css',
                'resources/js/app.jsx',
            ],
            refresh: true,
        }),
        react(),
    ].filter(Boolean),
    resolve: {
        alias: {
            '@': path.resolve(__dirname, './resources/js'),
        },
    },
    test: {
        environment: 'jsdom',
        setupFiles: ['./resources/js/setupTests.js'],
        globals: true,
        include: ['resources/js/**/*.{test,spec}.{js,jsx}'],
        pool: 'forks',
    },
});
