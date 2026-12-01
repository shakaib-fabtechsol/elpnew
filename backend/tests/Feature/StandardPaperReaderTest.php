<?php

namespace Tests\Feature;

use App\Services\Documents\Standard\Mrz;
use App\Services\Documents\Standard\OcrUnavailable;
use App\Services\Documents\Standard\StandardPaperReader;
use App\Services\Documents\Standard\TextExtractor;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;

/**
 * The five papers Add Employee reads without AI - Civil ID, passport, lawyer
 * card, employment contract, CV - each into the record's own fields, every
 * value with how sure the reading is.
 */
class StandardPaperReaderTest extends ApiTestCase
{
    /** The specimen passport of ICAO 9303 part 4 (check digits as published). */
    private const PASSPORT_MRZ = "P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<\nL898902C36UTO7408122F1204159ZE184226B<<<<<10";

    /** The specimen ID card of ICAO 9303 part 5. */
    private const CARD_MRZ = "I<UTOD231458907<<<<<<<<<<<<<<<\n7408122F1204159UTO<<<<<<<<<<<6\nERIKSSON<<ANNA<MARIA<<<<<<<<<<";

    private function reader(): StandardPaperReader
    {
        return app(StandardPaperReader::class);
    }

    private function value(array $read, string $key): mixed
    {
        return $read['fields'][$key]['value'] ?? null;
    }

    public function test_the_check_digit_is_the_icao_one(): void
    {
        $this->assertSame(6, Mrz::checkDigit('L898902C3'));
        $this->assertSame(2, Mrz::checkDigit('740812'));
        $this->assertSame(9, Mrz::checkDigit('120415'));
    }

    public function test_a_passport_is_read_from_its_machine_readable_zone(): void
    {
        $read = $this->reader()->readText("PASSPORT\nsome blurred print\n".self::PASSPORT_MRZ);

        $this->assertSame('passport', $read['typeKey']);
        $this->assertSame('standard', $read['engine']);
        $this->assertSame('L898902C3', $this->value($read, 'passportNumber'));
        $this->assertSame(Mrz::SURE, $read['fields']['passportNumber']['confidence']);
        $this->assertSame('Anna Maria Eriksson', $this->value($read, 'employeeName'));
        $this->assertSame('1974-08-12', $this->value($read, 'dateOfBirth'));
        $this->assertSame('2012-04-15', $this->value($read, 'passportExpiry'));
        $this->assertSame('Female', $this->value($read, 'gender'));
    }

    public function test_a_misread_mrz_value_is_kept_but_marked_unsure(): void
    {
        // One digit of the passport number misread: its check digit no longer agrees.
        $read = $this->reader()->readText(str_replace('L898902C3', 'L898962C3', self::PASSPORT_MRZ), '', 'passport');

        $this->assertSame('L898962C3', $this->value($read, 'passportNumber'));
        $this->assertSame(Mrz::UNSURE, $read['fields']['passportNumber']['confidence']);
        // The dates still pass their own checks.
        $this->assertSame(Mrz::SURE, $read['fields']['dateOfBirth']['confidence']);
    }

    public function test_a_passport_whose_mrz_cannot_be_read_is_read_from_its_labels(): void
    {
        $page = <<<'TEXT'
        PASSPORT
        Passport No: K4417290
        Surname: AL KINDI
        Given Names: AISHA SAID
        Nationality: Omani
        Date of Birth: 05/11/1990
        Sex: F
        Date of Expiry: 14/02/2031
        TEXT;

        $read = $this->reader()->readText($page, '', 'passport');

        $this->assertSame('K4417290', $this->value($read, 'passportNumber'));
        $this->assertSame('Aisha Said Al Kindi', $this->value($read, 'employeeName'));
        $this->assertSame('1990-11-05', $this->value($read, 'dateOfBirth'));
        $this->assertSame('2031-02-14', $this->value($read, 'passportExpiry'));
        $this->assertSame('Female', $this->value($read, 'gender'));
        $this->assertSame('Omani', $this->value($read, 'nationality'));
        // Read from print, not from a checked zone: below the machine-readable trust.
        $this->assertLessThan(Mrz::SURE, $read['fields']['passportNumber']['confidence']);
    }

    public function test_an_omani_passport_names_the_nationality_as_the_form_does(): void
    {
        [$number, $birth, $expiry] = ['A1234567<', '920312', '300822'];
        $line2 = $number.Mrz::checkDigit($number).'OMN'.$birth.Mrz::checkDigit($birth).'M'
            .$expiry.Mrz::checkDigit($expiry).str_repeat('<', 14).'0';
        $composite = substr($line2, 0, 10).substr($line2, 13, 7).substr($line2, 21, 22);
        $mrz = "P<OMNAL<HARTHY<<SALIM<KHALID<<<<<<<<<<<<<<<<\n".$line2.Mrz::checkDigit($composite);

        $read = $this->reader()->readText($mrz);

        $this->assertSame('Omani', $this->value($read, 'nationality'));
        $this->assertSame('Male', $this->value($read, 'gender'));
        $this->assertSame('2030-08-22', $this->value($read, 'passportExpiry'));
        $this->assertSame('Salim Khalid Al Harthy', $this->value($read, 'employeeName'));
    }

    public function test_a_civil_id_is_read_from_its_labels_and_the_card_mrz(): void
    {
        $front = <<<'TEXT'
        SULTANATE OF OMAN
        سلطنة عمان
        RESIDENT CARD
        Civil Number: 12345678
        Name: SALIM KHALID AL HARTHI
        الاسم: سالم خالد الحارثي
        Date of Birth: 12/03/1992
        Expiry Date: 22/08/2029
        Sex: M
        Nationality: Omani
        TEXT;

        $read = $this->reader()->readText($front, '', 'civilId');

        $this->assertSame('12345678', $this->value($read, 'civilId'));
        $this->assertSame(90, $read['fields']['civilId']['confidence']);
        $this->assertSame('Salim Khalid Al Harthi', $this->value($read, 'employeeName'));
        $this->assertSame('سالم خالد الحارثي', $this->value($read, 'arabicName'));
        $this->assertSame('1992-03-12', $this->value($read, 'dateOfBirth'));
        $this->assertSame('2029-08-22', $this->value($read, 'idExpiry'));
        $this->assertSame('Male', $this->value($read, 'gender'));
        $this->assertSame('Omani', $this->value($read, 'nationality'));

        // The back of a card: its MRZ alone is enough to know it and read it.
        $back = $this->reader()->readText(self::CARD_MRZ);
        $this->assertSame('civilId', $back['typeKey']);
        $this->assertSame('D23145890', $this->value($back, 'civilId'));
        $this->assertSame('2012-04-15', $this->value($back, 'idExpiry'));
    }

    public function test_a_lawyer_card_gives_the_number_the_expiry_and_the_court_level(): void
    {
        $card = <<<'TEXT'
        OMAN BAR ASSOCIATION
        Lawyer Card
        Name: Fatima Said Al Rashdi
        Registration No: LC-2041/17
        Court: Appeal Court
        Valid Until: 31-12-2027
        TEXT;

        $read = $this->reader()->readText($card);

        $this->assertSame('lawyerCard', $read['typeKey']);
        $this->assertSame('LC-2041/17', $this->value($read, 'lawyerCardNo'));
        $this->assertSame('2027-12-31', $this->value($read, 'lawyerCardExpiry'));
        $this->assertSame('Fatima Said Al Rashdi', $this->value($read, 'employeeName'));
        $this->assertSame('Appeal Court Lawyer', $this->value($read, 'practiceLevel'));
        $this->assertSame('Appeal Court Lawyer', $this->value($read, 'grade'));
        $this->assertSame('Judicial', $this->value($read, 'department'));
    }

    public function test_an_employment_contract_gives_the_job_the_pay_and_the_terms(): void
    {
        $contract = <<<'TEXT'
        EMPLOYMENT CONTRACT
        This contract is made between the Firm (First Party) and
        Employee Name: Ahmed Salim Al Balushi
        Civil ID No: 87654321
        Position: Legal Consultant
        Commencement Date: 1 March 2026
        This is an indefinite term contract on a full-time basis.
        Basic Salary: OMR 1,200.000 per month
        Housing Allowance: OMR 250
        Transport Allowance: 100.000
        Either party may end this contract by giving one (1) month written notice.
        TEXT;

        $read = $this->reader()->readText($contract);

        $this->assertSame('contract', $read['typeKey']);
        $this->assertSame('Ahmed Salim Al Balushi', $this->value($read, 'employeeName'));
        $this->assertSame('87654321', $this->value($read, 'civilId'));
        $this->assertSame('Legal Consultant', $this->value($read, 'occupation'));
        $this->assertSame('Judicial', $this->value($read, 'department'));
        $this->assertSame('2026-03-01', $this->value($read, 'dateOfJoining'));
        $this->assertSame('Indefinite-term', $this->value($read, 'contractType'));
        $this->assertSame('Full-Time', $this->value($read, 'employmentType'));
        $this->assertSame('1200.000', $this->value($read, 'salary'));
        $this->assertSame('250.000', $this->value($read, 'housing'));
        $this->assertSame('100.000', $this->value($read, 'transport'));
        $this->assertSame('1 Month', $this->value($read, 'noticePeriod'));
    }

    public function test_a_cv_gives_the_person_their_education_languages_and_summary(): void
    {
        $cv = <<<'TEXT'
        Sarah Ahmed Al Lawati
        Legal Consultant
        sarah.lawati@example.com | +968 9123 4567
        Address: Al Khuwair, Muscat

        PROFILE
        Legal consultant with eight years of experience in commercial litigation
        and contract drafting before the courts of appeal.

        EDUCATION
        Master of Laws (LLM) in Commercial Law, 2018
        University of London
        Bachelor of Law, 2015

        LANGUAGES
        Arabic, English, French
        TEXT;

        $read = $this->reader()->readText($cv, '', 'cv');

        $this->assertSame('Sarah Ahmed Al Lawati', $this->value($read, 'employeeName'));
        $this->assertSame('sarah.lawati@example.com', $this->value($read, 'personalEmail'));
        // The country code is the form's own box; the number is the rest.
        $this->assertSame('9123 4567', $this->value($read, 'phone'));
        $this->assertSame('Al Khuwair, Muscat', $this->value($read, 'address'));
        $this->assertSame('Legal Consultant', $this->value($read, 'occupation'));
        $this->assertSame("Master's Degree", $this->value($read, 'highestEducation'));
        $this->assertSame(['Arabic', 'English', 'French'], $this->value($read, 'languages'));
        $this->assertStringStartsWith('Legal consultant with eight years', $this->value($read, 'cvSummary'));
        $this->assertSame('Commercial Law', $read['qualification']['specialization']);
        $this->assertSame('University of London', $read['qualification']['institution']);
        $this->assertSame('2018', $read['qualification']['year']);
    }

    public function test_a_label_ocr_cut_short_still_finds_its_date(): void
    {
        // As Tesseract 5.3 reads a card whose photo box crowds the label.
        $ocr = "SULTANATE OF OMAN - IDENTITY CARD\nCivil Number: 20481357\nName: HAMAD NASSER AL HABSI\nirth:\nPHOTO Date of Birt 07/06/1994\nSex: Male\nExpiry Date: 30/09/2030";

        $read = $this->reader()->readText($ocr, '', 'civilId');

        $this->assertSame('1994-06-07', $this->value($read, 'dateOfBirth'));
        $this->assertSame('2030-09-30', $this->value($read, 'idExpiry'));
    }

    public function test_a_card_whose_labels_cannot_be_read_gives_its_dates_by_position_for_review(): void
    {
        $ocr = "IDENTITY CARD\n20481357\nHAMAD NASSER AL HABSI\n07/06/1994\n30/09/2030\n12/01/2020";

        $read = $this->reader()->readText($ocr, '', 'civilId');

        $this->assertSame('1994-06-07', $this->value($read, 'dateOfBirth'));
        $this->assertSame('2030-09-30', $this->value($read, 'idExpiry'));
        // Found without a label: below the review line, so it is checked.
        $this->assertLessThan(80, $read['fields']['dateOfBirth']['confidence']);
    }

    public function test_a_lawyers_cv_is_known_by_its_sections_and_not_taken_for_a_lawyer_card(): void
    {
        $cv = "Hamad Nasser Al Habsi\nLawyer\nPROFILE\nLawyer admitted before the Primary Courts.\nEXPERIENCE\nLawyer, Muscat - 2020 to present\nLegal Associate, Muscat - 2018 to 2020\nEDUCATION\nBachelor of Law, 2018";

        $read = $this->reader()->readText($cv);

        $this->assertSame('cv', $read['typeKey']);
        $this->assertSame('Hamad Nasser Al Habsi', $this->value($read, 'employeeName'));
        // The title held now (top), not an earlier one further down.
        $this->assertSame('Lawyer', $this->value($read, 'occupation'));
        $this->assertSame('Primary Court Lawyer', $this->value($read, 'practiceLevel'));
    }

    public function test_mrz_filler_misread_as_letters_is_not_taken_for_a_name(): void
    {
        $mrz = str_replace('ERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<', 'ERIKSSON<<ANNA<MARIA<<<<<<<<<<<<CKKKKKKK', self::PASSPORT_MRZ);

        $read = $this->reader()->readText($mrz);

        $this->assertSame('Anna Maria Eriksson', $this->value($read, 'employeeName'));
    }

    public function test_nothing_is_made_up_for_a_paper_that_says_nothing(): void
    {
        $read = $this->reader()->readText("a blank page\nwith nothing on it", '', 'civilId');

        $this->assertSame('civilId', $read['typeKey']);
        $this->assertSame([], $read['fields']);
    }

    public function test_the_endpoint_reads_the_five_papers_without_ai_and_says_when_ocr_is_missing(): void
    {
        Http::fake();
        config(['services.gemini.key' => 'test-key']);
        $this->app->instance(TextExtractor::class, new class extends TextExtractor
        {
            public function extract(UploadedFile $file, bool $quick = false): array
            {
                return ['text' => "PASSPORT\n".StandardPaperReaderTest::mrz(), 'mrzText' => '', 'method' => 'ocr'];
            }
        });

        $this->as('admin')->post($this->api('employees/papers/read'), ['file' => UploadedFile::fake()->image('passport.jpg')], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath('data.available', true)
            ->assertJsonPath('data.typeKey', 'passport')
            ->assertJsonPath('data.engine', 'standard')
            ->assertJsonPath('data.method', 'ocr')
            ->assertJsonPath('data.fields.passportNumber.value', 'L898902C3');
        // Read without the AI, though one is connected.
        Http::assertNothingSent();

        $this->app->instance(TextExtractor::class, new class extends TextExtractor
        {
            public function extract(UploadedFile $file, bool $quick = false): array
            {
                throw new OcrUnavailable('tesseract is not installed on the server.');
            }
        });
        $this->as('admin')->post($this->api('employees/papers/read'), ['file' => UploadedFile::fake()->image('id.jpg'), 'typeKey' => 'civilId'], ['Accept' => 'application/json'])
            ->assertStatus(422)
            ->assertJsonPath('message', fn ($message) => str_contains($message, 'not set up on the server'));
    }

    public static function mrz(): string
    {
        return self::PASSPORT_MRZ;
    }

    /*
     * Below: the OCR text of the client's bilingual sample papers (December
     * 2026), as Tesseract gave it - direction marks, blank lines, misread
     * small print and all. Names on the firm's own cards are replaced.
     */

    public function test_a_bilingual_passport_laid_out_as_a_grid_is_read(): void
    {
        $text = "Republic of the Sudan Passport =\n"
            ."\u{200F}رقم الجواز رمز الدولة نوع الجواز\u{200E}\n"
            ."Passport Type Country Code Passport No. +\n\n"
            ."\u{200F}م\u{200E} SDN K466655555\n\n"
            ."\u{200F}الإسم الكامل\u{200E} : :\n"
            ."Full Name \u{200F}د انور العطايا علي محمد\u{200E}\n"
            ."Anwar Alattaya Ali Mohammed i. 7\n"
            ."\u{200F}الجنس تاريخ الميلاد الجنسية\u{200E} : |\n"
            ."Naticnalty Date of Birth Sex \u{200F}ذكر\u{200E}\n"
            ."\u{200E}Sudanese 10/05/1970 Male\n"
            ."7 \u{200F}تاريخ الإنتهاء تاريخ الإصدار مكان الميلاد\u{200E}\n"
            ."ame Place of Birth Date of Issue Date of Expiry 4 ce i\n"
            ."\u{200F}السودان\u{200E} 7 Ne’\n"
            ."Sp 10/10/201 10/10/2027 1. =\n";
        // The zone as the MRZ pass read it: filler misread as K, both lines too long.
        $zone = "P<SDN<<ANWARKALATTAYA<ALI<MOHAMMED<<<<<<<<<<<K<\nK466655555SDN7005105M2710103<<<<<<KKKKKKK<<<<08";

        $read = $this->reader()->readText($text, $zone);

        $this->assertSame('passport', $read['typeKey']);
        $this->assertSame('K466655555', $this->value($read, 'passportNumber'));
        $this->assertSame('Anwar Alattaya Ali Mohammed', $this->value($read, 'employeeName'));
        $this->assertSame('انور العطايا علي محمد', $this->value($read, 'arabicName'));
        $this->assertSame('1970-05-10', $this->value($read, 'dateOfBirth'));
        // The issue date sits in the same row; a year cut to "201" is no date.
        $this->assertSame('2027-10-10', $this->value($read, 'passportExpiry'));
        $this->assertSame('Sudanese', $this->value($read, 'nationality'));
        $this->assertSame('Male', $this->value($read, 'gender'));
    }

    public function test_a_machine_readable_zone_misread_too_long_is_rebuilt(): void
    {
        $zone = Mrz::find("P<SDN<<ANWARKALATTAYA<ALI<MOHAMMED<<<<<<<<<<<K<\nK466655555SDN7005105M2710103<<<<<<KKKKKKK<<<<08");

        $this->assertSame('TD3', $zone['format']);
        $this->assertSame('K46665555', $zone['fields']['passportNumber']['value']);
        $this->assertSame('1970-05-10', $zone['fields']['dateOfBirth']['value']);
        $this->assertSame('2027-10-10', $zone['fields']['passportExpiry']['value']);
        // The sample's check digits are made up: kept, but for the person to check.
        $this->assertSame(Mrz::UNSURE, $zone['fields']['dateOfBirth']['confidence']);
    }

    public function test_another_countrys_national_id_card_is_read_as_the_id_card(): void
    {
        $text = "ag \u{200F}البطاقة القومية 207 جمهورية السودان\u{200E}\n"
            ."u Republic of the Sudan ee National ID Card\n"
            ."أنور العطايا على محمد الإسم الكامل\n"
            ."\u{200E}Full Name Anwar Alattaya Ali Mohammed\u{200F}\n"
            ."داذ الجنسية الرقم القو\n"
            ."\u{200E}a ID No. 298765432109 Nationality eae\u{200F}\n"
            ."Sudanese\n"
            ."5 الجذ تاريخ الميلاد\n"
            ."Date ves 10/ 05/ 1970 hg ee\n"
            ."ee \u{200F}ار تاريخ الانتهاء السودان مكان الميلاد\u{200E} pict\n"
            ."Place of Birth \u{200F}سيد بودن\u{200E} 0 10/10/2027 7 Bye = 5\n";

        $read = $this->reader()->readText($text);

        $this->assertSame('civilId', $read['typeKey']);
        $this->assertSame('298765432109', $this->value($read, 'civilId'));
        $this->assertSame('Anwar Alattaya Ali Mohammed', $this->value($read, 'employeeName'));
        // Read right to left, the name comes before its label on the line.
        $this->assertSame('أنور العطايا على محمد', $this->value($read, 'arabicName'));
        $this->assertSame('1970-05-10', $this->value($read, 'dateOfBirth'));
        $this->assertSame('2027-10-10', $this->value($read, 'idExpiry'));
        $this->assertSame('Sudanese', $this->value($read, 'nationality'));
    }

    public function test_an_omani_civil_id_with_its_labels_above_and_below_the_values(): void
    {
        $text = "سلطنة غمان\n\nوزارة الداخلية البطاقة المندنية\n"
            ."\u{200E}SULTANATE OF OMAN Ministry of Interior 11\u{200F}\n\u{200E}CIVIL ID CARD\u{200F}\n\n"
            ."8 . الاسم\n\n"
            ."سالم حمد سعيد البوسعيدي \u{200E}Name\u{200F}\n\n"
            ."Salim Hamad Said Al Busaidi\n\n"
            ."الرقم المدني\n\nCivlioNo. 1234567\n\n"
            ."تاريخ الميلاد\n\nDate of Birth 9/4/1985\n\n"
            ."coc?” 2/2/2027\n\nExpiry Date\n";

        $read = $this->reader()->readText($text);

        $this->assertSame('civilId', $read['typeKey']);
        // The label's small print misread ("Civlio No."): the number is still taken.
        $this->assertSame('1234567', $this->value($read, 'civilId'));
        $this->assertSame('Salim Hamad Said Al Busaidi', $this->value($read, 'employeeName'));
        // The letter م is not taken for a line break: the whole name is there.
        $this->assertSame('سالم حمد سعيد البوسعيدي', $this->value($read, 'arabicName'));
        $this->assertSame('1985-04-09', $this->value($read, 'dateOfBirth'));
        // Printed above its label.
        $this->assertSame('2027-02-02', $this->value($read, 'idExpiry'));
        $this->assertSame('Omani', $this->value($read, 'nationality'));
    }

    public function test_a_lawyer_card_with_its_labels_in_one_row_and_values_in_the_next(): void
    {
        $text = "بطاقة المحاماة \u{200E}SADEED\u{200F}\n\nLawyer Card\n\nاسم المحامي\n\n"
            ."\u{200E}Lawyer Name\u{200F}\n\n"
            .": ; 00 و ل - “١ت \u{200E}a\u{200F}\n\n"
            ."{= Salim Hamad Said Al Busaidi\n\n"
            ."\u{200F}تاريخ انننهاء البطاقة جم درجة التقاضي رقم بطاقة المحاماة\u{200E}\n"
            ."Lawyer Card No. 2, Litigation Grade Card Expiry Date\n\n"
            ."9/4/2027 عليا 1/2026\n\nHigher (Supreme)\n";

        $read = $this->reader()->readText($text);

        $this->assertSame('lawyerCard', $read['typeKey']);
        // 1/2026 is the card's number; 9/4/2027 beside it is a date.
        $this->assertSame('1/2026', $this->value($read, 'lawyerCardNo'));
        $this->assertSame('Salim Hamad Said Al Busaidi', $this->value($read, 'employeeName'));
        $this->assertSame('2027-04-09', $this->value($read, 'lawyerCardExpiry'));
        $this->assertSame('Supreme Court Lawyer', $this->value($read, 'practiceLevel'));
        $this->assertSame('Lawyer', $this->value($read, 'occupation'));
    }

    public function test_an_arabic_cv_taken_off_a_pdf_is_read(): void
    {
        // pdftotext's text: embedding marks around each line, and the
        // lam-alef ligature written backwards ("اإللكتروني", "المؤهالت").
        $text = "\u{202B}محمد اليحيائي\u{202C}\n"
            ."\u{202B}محام | خريج كلية الشرطة | حاصل على درجة الماجستير\u{202C}\n"
            ."\u{202B}الهاتف\u{202A}: 99111111\u{202C}\u{202C}\n"
            ."\u{202B}البريد اإللكتروني\u{202A}: mmmm@example.om\u{202C}\u{202C}\n"
            ."\u{202B}سلطنة عُمان\u{202C}\n\n"
            ."\u{202B}نبذة مهنية\u{202C}\n"
            ."\u{202B}محام ذو خلفية مهنية وأكاديمية في مجال المحاماة.\u{202C}\n\n"
            ."\u{202B}الخبرة المهنية\u{202C}\n\u{202B}محامٍ\u{202C}\n\n"
            ."\u{202B}المؤهالت األكاديمية\u{202C}\n\u{202B}درجة الماجستير\u{202C}\n\n"
            ."\u{202B}اللغات\u{202C}\n\u{202B}العربية - الإنجليزية\u{202C}\n";

        $read = $this->reader()->readText($text);

        $this->assertSame('cv', $read['typeKey']);
        $this->assertSame('محمد اليحيائي', $this->value($read, 'arabicName'));
        $this->assertSame('Lawyer', $this->value($read, 'occupation'));
        $this->assertSame("Master's Degree", $this->value($read, 'highestEducation'));
        $this->assertSame('99111111', $this->value($read, 'phone'));
        $this->assertSame('mmmm@example.om', $this->value($read, 'personalEmail'));
        $this->assertSame(['Arabic', 'English'], $this->value($read, 'languages'));
        $this->assertSame('محام ذو خلفية مهنية وأكاديمية في مجال المحاماة.', $this->value($read, 'cvSummary'));
    }

    public function test_a_cv_title_the_form_does_not_list_is_matched_to_the_nearest_one(): void
    {
        $text = "Anwar Alattaya Ali Mohammed\nLegal Counsel | Oil & Gas\n"
            ."Personal information\nDate of Birth: 10 May 1970\nLocation: Muscat, Oman * Postgraduate Diploma in Oil & Gas Law 2002\n"
            ."Education\nBachelor of Law (LLB) 1992 - 1996\n";

        $read = $this->reader()->readText($text);

        $this->assertSame('cv', $read['typeKey']);
        $this->assertSame('Legal Consultant', $this->value($read, 'occupation'));
        $this->assertSame('1970-05-10', $this->value($read, 'dateOfBirth'));
        // The next column of a two-column CV is not part of the address.
        $this->assertSame('Muscat, Oman', $this->value($read, 'address'));
    }

    public function test_several_readings_of_a_photo_agree_on_each_value(): void
    {
        $f = fn ($value, $confidence) => ['value' => $value, 'confidence' => $confidence];
        $fields = StandardPaperReader::agree([
            // The first reading misread a digit, cut nothing; the others the reverse.
            ['civilId' => $f('2111111', 90), 'arabicName' => $f('محمد عبدالله سعيد اليحيائي', 90), 'employeeName' => $f('Mohammed Al Yahyai', 75)],
            ['civilId' => $f('1111111', 90), 'arabicName' => $f('محمد عبدالله سعيد', 65), 'employeeName' => $f('Mohammed Al Yahyai', 75)],
            // The scattered-text reading put a label beside stray print.
            ['civilId' => $f('1111111', 90), 'arabicName' => $f('محمد عبدالله سعيد', 65), 'employeeName' => $f('Lon Lie', 90)],
        ], [1, 1, 0.75]);

        $this->assertSame('1111111', $fields['civilId']['value']);
        $this->assertSame(95, $fields['civilId']['confidence']);
        // One sure reading outweighs two unsure ones.
        $this->assertSame('محمد عبدالله سعيد اليحيائي', $fields['arabicName']['value']);
        // Two readings that agree outweigh the scattered one.
        $this->assertSame('Mohammed Al Yahyai', $fields['employeeName']['value']);
    }
}
