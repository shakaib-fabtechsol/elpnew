<?php

namespace App\Services\Documents\Standard;

use Illuminate\Http\UploadedFile;
use Symfony\Component\Process\Process;

/**
 * The text on an uploaded paper, without AI.
 *
 *   PDF with text in it   pdftotext (poppler), as laid out on the page
 *   scanned PDF           its first pages rendered (pdftoppm), then OCR
 *   photo / scan          OCR with Tesseract, English and Arabic
 *
 * OCR is run a second time restricted to the characters of a
 * machine-readable zone, which reads a passport's or ID card's MRZ far more
 * cleanly than the general pass does.
 *
 * The programs are set in config/services.php (ocr.*) and installed on the
 * server with: apt install tesseract-ocr tesseract-ocr-ara poppler-utils
 */
class TextExtractor
{
    /** Below this many characters a PDF is taken for a scan and read by OCR. */
    private const PDF_TEXT_MIN = 40;

    private const MRZ_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<';

    /**
     * @return array{text:string, mrzText:string, method:string, variants?:list<string>}
     *
     * @throws OcrUnavailable
     */
    public function extract(UploadedFile $file, bool $quick = false): array
    {
        $path = $file->getRealPath();
        $isPdf = $file->getMimeType() === 'application/pdf' || strtolower($file->getClientOriginalExtension()) === 'pdf';

        if ($isPdf) {
            $text = $this->pdfText($path);
            if (mb_strlen(trim($text)) >= self::PDF_TEXT_MIN) {
                return ['text' => $text, 'mrzText' => $text, 'method' => 'pdf-text'];
            }
            $images = $this->pdfPages($path);
        } else {
            $images = [$path];
        }

        $text = '';
        $mrz = '';
        // Further readings of the same paper: its black-and-white copy, read
        // as a block and as scattered text. One reading of a photographed
        // card misreads a digit now and then (a civil number 1111111 read as
        // 2111111); the reader keeps what most readings agree on.
        $variants = [[], []];
        try {
            foreach ($images as $image) {
                $prepared = $this->prepare($image);
                // Page mode 4 (one column of lines of any size) keeps a card's
                // label and its value on the same line, where the default
                // layout analysis splits them into two columns.
                $text .= $this->ocr($prepared, $this->languages(), 4)."\n";
                $mrz .= $this->ocr($prepared, 'eng', 6, self::MRZ_CHARS)."\n";
                // Telling what a paper is needs one reading, not three.
                if (! $quick) {
                    // Without PHP's image functions (GD) there is no black-and-
                    // white copy: the same paper is then read again as it is,
                    // as a block and as scattered text - Tesseract's own
                    // thresholding still reads those right where the column
                    // reading misread a digit.
                    $bw = $this->blackAndWhite($image);
                    $again = $bw ?? $prepared;
                    $variants[0][] = $this->ocr($again, $this->languages(), 6);
                    $variants[1][] = $this->ocr($again, $this->languages(), 11);
                    if ($bw) {
                        @unlink($bw);
                    }
                }
                if ($prepared !== $image) {
                    @unlink($prepared);
                }
            }
        } finally {
            if ($isPdf) {
                array_map(fn ($page) => @unlink($page), $images);
            }
        }

        return [
            'text' => $text,
            'mrzText' => $mrz,
            'method' => 'ocr',
            'variants' => array_values(array_filter(array_map(fn ($pages) => implode("\n", $pages), $variants), fn ($t) => trim($t) !== '')),
        ];
    }

    private function pdfText(string $path): string
    {
        return $this->run([config('services.ocr.pdftotext', 'pdftotext'), '-layout', '-enc', 'UTF-8', $path, '-'], 'pdftotext');
    }

    /** @return list<string> the first pages as PNG files */
    private function pdfPages(string $path): array
    {
        $prefix = tempnam(sys_get_temp_dir(), 'sadeed-page-');
        @unlink($prefix);
        $this->run([config('services.ocr.pdftoppm', 'pdftoppm'), '-r', '300', '-png', '-f', '1', '-l', '3', $path, $prefix], 'pdftoppm');

        return glob($prefix.'*.png') ?: [];
    }

    /**
     * A photo of a card made easier to read: grey, evened out, and large
     * enough that small print is several pixels tall. Left as it is when
     * Imagick is not there.
     */
    private function prepare(string $image): string
    {
        if (! class_exists(\Imagick::class)) {
            return $this->prepareWithGd($image);
        }
        try {
            $picture = new \Imagick($image);
            $picture->autoOrient();
            $picture->setImageColorspace(\Imagick::COLORSPACE_GRAY);
            if ($picture->getImageWidth() < 2000) {
                $scale = 2000 / max(1, $picture->getImageWidth());
                $picture->resizeImage((int) ($picture->getImageWidth() * $scale), (int) ($picture->getImageHeight() * $scale), \Imagick::FILTER_LANCZOS, 1);
            }
            $picture->normalizeImage();
            $picture->setImageFormat('png');
            $out = tempnam(sys_get_temp_dir(), 'sadeed-ocr-').'.png';
            $picture->writeImage($out);
            $picture->clear();

            return $out;
        } catch (\Throwable) {
            return $image;
        }
    }

    /**
     * The paper in black and white: grey, scaled to about 2400 pixels wide, and
     * every pixel set black or white at the level that best parts the ink
     * from the paper (Otsu's method on its histogram). Patterned card
     * backgrounds drop away, and small print keeps its shape.
     */
    private function blackAndWhite(string $image): ?string
    {
        if (! function_exists('imagecreatefromstring')) {
            return null;
        }
        try {
            $source = @imagecreatefromstring((string) file_get_contents($image));
            if (! $source) {
                return null;
            }
            $width = imagesx($source);
            $height = imagesy($source);
            // Too small to hold readable print: not worth a second reading.
            if ($width < 300 || $height < 150) {
                imagedestroy($source);

                return null;
            }
            // 2400 wide, but never more than about 6 million pixels (a tall
            // page scan), and never more than three times its own size.
            $target = (int) min(2400, $width * 3, sqrt(6_000_000 * $width / $height));
            $picture = imagescale($source, $target, (int) round($height * $target / $width), IMG_BICUBIC) ?: $source;
            if ($picture !== $source) {
                imagedestroy($source);
            }
            imagefilter($picture, IMG_FILTER_GRAYSCALE);
            $w = imagesx($picture);
            $h = imagesy($picture);

            $histogram = array_fill(0, 256, 0);
            for ($y = 0; $y < $h; $y += 2) {
                for ($x = 0; $x < $w; $x += 2) {
                    $histogram[imagecolorat($picture, $x, $y) & 0xFF]++;
                }
            }
            $level = self::otsu($histogram);

            $black = imagecolorallocate($picture, 0, 0, 0);
            $white = imagecolorallocate($picture, 255, 255, 255);
            for ($y = 0; $y < $h; $y++) {
                for ($x = 0; $x < $w; $x++) {
                    imagesetpixel($picture, $x, $y, (imagecolorat($picture, $x, $y) & 0xFF) < $level ? $black : $white);
                }
            }
            $out = tempnam(sys_get_temp_dir(), 'sadeed-bw-').'.png';
            imagepng($picture, $out);
            imagedestroy($picture);

            return $out;
        } catch (\Throwable) {
            return null;
        }
    }

    /** The grey level that best splits a histogram in two (Otsu). */
    private static function otsu(array $histogram): int
    {
        $total = array_sum($histogram);
        $sum = 0;
        foreach ($histogram as $level => $count) {
            $sum += $level * $count;
        }
        $sumBack = 0;
        $weightBack = 0;
        $best = 0;
        $level = 128;
        foreach ($histogram as $t => $count) {
            $weightBack += $count;
            if ($weightBack === 0) {
                continue;
            }
            $weightFore = $total - $weightBack;
            if ($weightFore === 0) {
                break;
            }
            $sumBack += $t * $count;
            $meanBack = $sumBack / $weightBack;
            $meanFore = ($sum - $sumBack) / $weightFore;
            $between = $weightBack * $weightFore * ($meanBack - $meanFore) ** 2;
            if ($between > $best) {
                $best = $between;
                $level = $t;
            }
        }

        return $level;
    }

    /** The same clean-up with PHP's GD, where Imagick is not installed. */
    private function prepareWithGd(string $image): string
    {
        if (! function_exists('imagecreatefromstring')) {
            return $image;
        }
        try {
            $picture = @imagecreatefromstring((string) file_get_contents($image));
            if (! $picture) {
                return $image;
            }
            $width = imagesx($picture);
            if ($width < 2000) {
                $scaled = imagescale($picture, 2000, (int) round(imagesy($picture) * 2000 / max(1, $width)), IMG_BICUBIC);
                if ($scaled) {
                    imagedestroy($picture);
                    $picture = $scaled;
                }
            }
            imagefilter($picture, IMG_FILTER_GRAYSCALE);
            imagefilter($picture, IMG_FILTER_CONTRAST, -20);
            $out = tempnam(sys_get_temp_dir(), 'sadeed-ocr-').'.png';
            imagepng($picture, $out);
            imagedestroy($picture);

            return $out;
        } catch (\Throwable) {
            return $image;
        }
    }

    private function ocr(string $image, string $languages, int $pageMode, ?string $whitelist = null): string
    {
        $command = [config('services.ocr.tesseract', 'tesseract'), $image, 'stdout', '-l', $languages, '--psm', (string) $pageMode];
        if ($whitelist) {
            array_push($command, '-c', 'tessedit_char_whitelist='.$whitelist);
        }

        return $this->run($command, 'tesseract');
    }

    /** English, with Arabic as well where its language data is installed. */
    private function languages(): string
    {
        static $languages = null;
        if ($languages === null) {
            $list = $this->run([config('services.ocr.tesseract', 'tesseract'), '--list-langs'], 'tesseract');
            $languages = preg_match('/^ara$/m', $list) ? 'eng+ara' : 'eng';
        }

        return $languages;
    }

    /** @throws OcrUnavailable */
    private function run(array $command, string $program): string
    {
        $process = new Process($command, null, ['OMP_THREAD_LIMIT' => '1']);
        $process->setTimeout(60);
        try {
            $process->run();
        } catch (\Throwable $e) {
            throw new OcrUnavailable($program.' could not be run: '.$e->getMessage());
        }
        // 127: the program is not installed.
        if ($process->getExitCode() === 127 || str_contains($process->getErrorOutput(), 'not found')) {
            throw new OcrUnavailable($program.' is not installed on the server.');
        }

        return $process->getOutput();
    }
}
