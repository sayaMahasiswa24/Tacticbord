<?php

namespace App\Http\Controllers;

use App\Models\SavedTactic;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class TacticalBoardController extends Controller
{
    /**
     * Display the main tactical board interface.
     */
    public function index(): Response
    {
        $savedTactics = SavedTactic::latest()->limit(50)->get()->map(fn (SavedTactic $st) => $st->toBoardArray());

        return Inertia::render('TacticalBoard/Index', [
            ...$this->loadMasterData(),
            'savedTactics' => $savedTactics,
        ]);
    }

    /**
     * Store a newly created tactic in database.
     */
    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate(SavedTactic::boardValidationRules());

        $tactic = new SavedTactic(['is_public' => true]);
        $tactic->fillBoardAttributes($validated)->save();

        return redirect()->back()->with('success', 'Taktik berhasil disimpan ke database SQLite.');
    }

    /**
     * Show a specific saved tactic.
     */
    public function show(SavedTactic $savedTactic): JsonResponse
    {
        return response()->json($savedTactic->toBoardArray());
    }

    /**
     * Remove the specified tactic from database.
     */
    public function destroy(SavedTactic $savedTactic): RedirectResponse
    {
        $savedTactic->delete();

        return redirect()->back()->with('success', 'Taktik berhasil dihapus dari database.');
    }
}
