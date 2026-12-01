<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\Documents\Standard\ClientPaperReader;
use App\Services\Documents\Standard\OcrUnavailable;
use App\Services\Documents\Standard\StandardPaperReader;
use App\Services\Documents\Standard\TextExtractor;
use App\Services\Invoices\StandardInvoiceReader;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Smart Add: the papers dropped in, and what is being added from them.
 *
 *   POST /smart-add/classify   files[] -> each file's kind of paper, and the
 *                              record they point to: an employee, a client,
 *                              a business partner - or both of the first two,
 *                              for an ID card alone, which the person decides.
 *
 * Each file is read once, quickly, only to tell what it is; the add window
 * it opens reads every paper in full, into its own fields.
 */
class SmartAddController extends Controller
{
    /** The record each kind of paper points to. */
    private const POINTS_TO = [
        'cv' => 'employee',
        'contract' => 'employee',
        'lawyerCard' => 'employee',
        'cr' => 'client',
        'poa' => 'client',
        'invoice' => 'partner',
        'civilId' => 'either',
        'passport' => 'either',
        'identity' => 'either',
    ];

    private const LABELS = [
        'cv' => 'CV', 'contract' => 'Employment Contract', 'lawyerCard' => 'Lawyer Card', 'cr' => 'Commercial Registration',
        'poa' => 'Power of Attorney', 'invoice' => 'Invoice', 'civilId' => 'ID Card', 'passport' => 'Passport', 'identity' => 'ID Card',
    ];

    public function __invoke(Request $request, TextExtractor $extractor, StandardPaperReader $papers, ClientPaperReader $client, StandardInvoiceReader $invoices): JsonResponse
    {
        $request->validate([
            'files' => ['required', 'array', 'min:1', 'max:15'],
            'files.*' => ['file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
        ]);

        $out = [];
        foreach ($request->file('files') as $index => $file) {
            try {
                $text = $extractor->extract($file, quick: true);
            } catch (OcrUnavailable) {
                $out[] = ['index' => $index, 'name' => $file->getClientOriginalName(), 'kind' => null, 'pointsTo' => null, 'label' => 'Not read'];

                continue;
            }
            // Client papers first: a power of attorney names lawyers and
            // their cards, and would otherwise pass for a lawyer card.
            $kind = match ($client->kindOf($text['text'])) {
                'cr' => 'cr',
                'poa' => 'poa',
                default => null,
            } ?? $papers->kindOf($text['text'], $text['mrzText']);
            if (! $kind && $invoices->readText($text['text'])) {
                $kind = 'invoice';
            }
            $out[] = [
                'index' => $index,
                'name' => $file->getClientOriginalName(),
                'kind' => $kind,
                'pointsTo' => self::POINTS_TO[$kind] ?? null,
                'label' => self::LABELS[$kind] ?? 'Other document',
            ];
        }

        return response()->json(['data' => ['files' => $out, 'record' => self::record($out)]]);
    }

    /**
     * What the papers add up to: the one record they all point to; "either"
     * when they are only ID cards (an employee or an individual client);
     * null when they point to different records, for the person to choose.
     */
    private static function record(array $files): ?string
    {
        $points = array_values(array_unique(array_filter(array_column($files, 'pointsTo'), fn ($p) => $p && $p !== 'either')));
        if (count($points) === 1) {
            return $points[0];
        }
        if ($points === [] && in_array('either', array_column($files, 'pointsTo'), true)) {
            return 'either';
        }

        return null;
    }
}
