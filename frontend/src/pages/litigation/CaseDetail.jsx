/* Restored as it was in the earlier SADEED (ELP-React) at the client's request,
 * so its leftovers are kept rather than rewritten. */
/* eslint-disable no-unused-vars, react-hooks/set-state-in-effect, react-hooks/preserve-manual-memoization */
import { useState, useEffect } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import countriesList from "@/data/countries";
import { TimePicker } from "@/components/ui/time-picker";
import { Scale, Save, ArrowLeft, ChevronLeft, ChevronRight, Upload, Copy, Plus, X, FileText, Printer, Pencil } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLitigation } from "@/context/LitigationContext";

// Case Option - vertical sidebar
const caseOptions = [
  { value: "edit", label: "Basic" },
  { value: "general", label: "File Data" },
  { value: "history", label: "Report" },
  { value: "task", label: "Task" },
  { value: "expenses", label: "Expenses" },
  { value: "judgment", label: "Request/Judgment" },
  { value: "deposit", label: "Deposit" },
  { value: "related_file", label: "Related file" },
  { value: "invoice", label: "Invoice" },
  { value: "close", label: "Close" },
];

// Pay For options for Expenses
const payForOptions = [
  { value: "court_fee", label: "Court Fee" },
  { value: "lawyer_fee", label: "Lawyer Fee" },
  { value: "translation", label: "Translation" },
  { value: "expert_fee", label: "Expert Fee" },
  { value: "travel", label: "Travel" },
  { value: "other", label: "Other" },
];

// Pay To options for Expenses
const payToOptions = [
  { value: "court", label: "Court" },
  { value: "lawyer", label: "Lawyer" },
  { value: "translator", label: "Translator" },
  { value: "expert", label: "Expert" },
  { value: "client", label: "Client" },
  { value: "other", label: "Other" },
];

// Request Type options for Expenses
const requestTypeOptions = [
  { value: "court_expenses", label: "Court expenses" },
  { value: "salary", label: "Salary" },
  { value: "government_fees", label: "Government fees" },
  { value: "expenses", label: "Expenses" },
  { value: "assets", label: "Assets" },
  { value: "loans", label: "Loans" },
];

// Conditional options based on Request Type selection
const courtExpensesOptions = [
  { value: "registration_fees", label: "Registration fees" },
  { value: "translation", label: "Translation" },
  { value: "expert_fees", label: "Expert fees" },
  { value: "court_fines", label: "Court fines" },
  { value: "other", label: "Other" },
];

const salaryOptions = [
  { value: "monthly_salary", label: "Monthly salary" },
  { value: "bonuses", label: "Bonuses" },
];

const governmentFeesOptions = [
  { value: "ministry_of_labour", label: "Ministry of Labour" },
  { value: "royal_oman_police", label: "Royal Oman Police" },
  { value: "social_security", label: "Social Security" },
  { value: "ministry_of_justice", label: "Ministry of Justice" },
  { value: "ministry_of_commerce", label: "Ministry of Commerce" },
  { value: "muscat_municipality", label: "Muscat Municipality" },
  { value: "dhofar_municipality", label: "Dhofar Municipality" },
];

const expensesOptions = [
  { value: "telephone_internet", label: "Telephone and Internet Exp" },
  { value: "electricity", label: "Electricity" },
  { value: "repair_main", label: "Repair and Main" },
  { value: "rent", label: "Rent" },
  { value: "interest_loan", label: "Interest on Loan if Any" },
  { value: "travel_transport", label: "Travel and Transport" },
  { value: "fuel", label: "Fuel" },
];

const assetsOptions = [
  { value: "accounts_receivable", label: "Accounts receivable" },
  { value: "real_estate_buildings", label: "Real estate and buildings" },
  { value: "equipment_machinery", label: "Equipment and machinery" },
];

// Request/Judgment Level options (same levels as caseLevels)
const requestJudgmentLevelOptions = [
  { value: "primary", label: "Primary" },
  { value: "appeal", label: "Appeal" },
  { value: "supreme", label: "Supreme" },
  { value: "execution", label: "Execution" },
  { value: "primary_different_panel", label: "Primary (Different Panel)" },
  { value: "appeal_different_panel", label: "Appeal (Different Panel)" },
  { value: "supreme_different_panel", label: "Supreme (Different Panel)" },
  { value: "primary_dispute", label: "Primary (Dispute)" },
  { value: "appeal_dispute", label: "Appeal (Dispute)" },
  { value: "supreme_dispute", label: "Supreme (Dispute)" },
];

// File Stage (renamed from Court Type)
const fileStages = [
  { value: "investment_trade", label: "Investment and Trade" },
  { value: "court_portal", label: "Court portal (Qadha)" },
  { value: "military", label: "Military judiciary" },
  { value: "corporate", label: "Corporate" },
  { value: "before_court", label: "Before court" },
];

// Case Levels (Fixed Order - Do Not Change)
const caseLevels = [
  { value: "primary", label: "Primary" },
  { value: "appeal", label: "Appeal" },
  { value: "supreme", label: "Supreme" },
  { value: "execution", label: "Execution" },
  { value: "primary_different_panel", label: "Primary (Different Panel)" },
  { value: "appeal_different_panel", label: "Appeal (Different Panel)" },
  { value: "supreme_different_panel", label: "Supreme (Different Panel)" },
  { value: "primary_dispute", label: "Primary (Dispute)" },
  { value: "appeal_dispute", label: "Appeal (Dispute)" },
  { value: "supreme_dispute", label: "Supreme (Dispute)" },
];

// CASE Classification (new)
const caseClassifications = [
  { value: "lawsuit", label: "Lawsuit" },
  { value: "orders", label: "Orders" },
  { value: "grievance", label: "Grievance" },
  { value: "petition", label: "Petition" },
  { value: "requests", label: "Requests" },
  { value: "opposition", label: "Opposition" },
  { value: "interpretation_of_judgment", label: "Interpretation of Judgment" },
  { value: "dispute", label: "Dispute" },
];

// CASE Stage (renamed from Case Status)
const caseStages = [
  { value: "registration", label: "Case Registration" },
  { value: "litigation", label: "Running Cases" },
  { value: "post_judgement", label: "Post Judgement" },
  { value: "active_execution", label: "Active Execution" },
  { value: "close", label: "Close file" },
];

// Case Stage options (renamed from Litigation Stages) - based on CASE Stage selection
const litigationStageOptions = [
  { value: "transfer_to_court", label: "Case Filing" },
  { value: "response_to_lawsuit", label: "Response" },
  { value: "comment_on_lawsuit", label: "Comment" },
  { value: "court_hearing", label: "Court hearing" },
  { value: "online_hearing", label: "Online hearing" },
  { value: "case_suspension", label: "Case suspension" },
  { value: "final_hearing", label: "Final hearing" },
  { value: "judgment", label: "Judgment" },
];

// Registration Stage Case Status options (Doc9 Page 1)
const registrationStageOptions = [
  { value: "review_documents", label: "Review documents" },
  { value: "request_additional_documents", label: "Request additional documents" },
  { value: "translate_documents", label: "Translate documents" },
  { value: "advisor_approval", label: "Advisor approval" },
  { value: "client_approval", label: "Client approval" },
  { value: "court_review", label: "Court review" },
  { value: "payment", label: "Payment" },
  { value: "court_notes", label: "Court Notes" },
  { value: "schedule_hearing", label: "Schedule a hearing" },
];

// Court Portal (Qadha) Registration Case Status options
const courtPortalRegistrationOptions = [
  { value: "document_review", label: "Document review" },
  { value: "requested_documents", label: "Requested documents" },
  { value: "translation", label: "Translation" },
  { value: "client_approval", label: "Client approval" },
  { value: "scanned", label: "Scanned" },
  { value: "payment_fees", label: "Payment - fees" },
  { value: "amend_the_memo", label: "Amend the memo" },
  { value: "payment_fee_difference", label: "Payment - fee difference" },
];

// Execution Stage Case Status options (Doc9 Page 4 - only for Execution level)
const executionStageOptions = [
  { value: "open_enforcement", label: "Open Enforcement" },
  { value: "enforcement_no", label: "Enforcement No." },
  { value: "announce_enforcement", label: "Announce Enforcement" },
  { value: "announcement_completed", label: "Announcement Completed" },
  { value: "travel_ban", label: "Travel Ban" },
  { value: "cr_attachment", label: "CR Attachment" },
  { value: "inquiry_request", label: "Inquiry Request" },
  { value: "inquiry_stage", label: "Inquiry Stage" },
  { value: "await_bank_reply", label: "Await Bank Reply" },
  { value: "imprisonment_request", label: "Imprisonment Request" },
  { value: "imprisonment_no", label: "Imprisonment No." },
  { value: "announce_vehicle_surrender", label: "Announce Vehicle Surrender" },
  { value: "imprisonment_order_issued", label: "Imprisonment Order Issued" },
  { value: "surrender_effective", label: "Surrender Effective" },
  { value: "vehicle_sale", label: "Vehicle Sale" },
  { value: "real_estate_sale", label: "Real Estate Sale" },
  { value: "temporary_suspension", label: "Temporary Suspension" },
  { value: "start_closure", label: "Start Closure" },
];

const postJudgementStageOptions = [
  { value: "receipt_of_judgment", label: "Receipt of judgment" },
  { value: "judgment_correction", label: "Judgment Correction" },
  { value: "judgment_notification", label: "Judgment notification" },
  { value: "appeal_period_begins", label: "Appeal period begins" },
  { value: "judgment_seal", label: "Judgment seal" },
  { value: "request_for_documents", label: "Request for documents" },
  { value: "non_execution_of_judgment", label: "Non-execution of judgment" },
  { value: "client_approval", label: "Client approval" },
];

const beforeLitigationStageOptions = [
  { value: "reconciliation", label: "Reconciliation" },
  { value: "police_station", label: "Police Station" },
  { value: "consumer_protection", label: "Consumer Protection" },
  { value: "public_prosecution", label: "Public Prosecution" },
  { value: "labour_dispute", label: "Labour Dispute" },
  { value: "equity", label: "Equity" },
];

// Before Court Case Status options
const beforeCourtCaseStatusOptions = [
  { value: "transfer_to_court", label: "Case Filing" },
  { value: "response_to_lawsuit", label: "Response" },
  { value: "comment_on_lawsuit", label: "Comment" },
  { value: "court_hearing", label: "Court hearing" },
  { value: "online_hearing", label: "Online hearing" },
  { value: "case_suspension", label: "Case suspension" },
  { value: "final_hearing", label: "Final hearing" },
  { value: "complaints_center", label: "Complaints Center" },
];

// Dispute Level options for Execution + Registration (Doc13)
const disputeLevelOptions = [
  { value: "primary", label: "Primary" },
  { value: "appeal", label: "Appeal" },
  { value: "supreme", label: "Supreme" },
];

// Governorates for Investment and Trade (all 11)
const governorates = [
  { value: "muscat", label: "Muscat" },
  { value: "dhofar", label: "Dhofar" },
  { value: "al_dakhleiyah", label: "Al Dakhleiyah" },
  { value: "al_buraimi", label: "Al Buraimi" },
  { value: "al_dhahira", label: "Al Dhahira" },
  { value: "al_wusta", label: "Al Wusta" },
  { value: "musandam", label: "Musandam" },
  { value: "batina_north", label: "Batina - North" },
  { value: "batina_south", label: "Batina - South" },
  { value: "sharqiyah_north", label: "Sharqiyah - North" },
  { value: "sharqiyah_south", label: "Sharqiyah - South" },
];

// Governorates for Court Portal (Qadha) - 9 governorates
const courtPortalGovernorates = [
  { value: "muscat", label: "Muscat" },
  { value: "dhofar", label: "Dhofar" },
  { value: "al_dakhleiyah", label: "Dakhliyah" },
  { value: "batina_south", label: "Al Batinah South" },
  { value: "batina_north", label: "Al Batinah North" },
  { value: "sharqiyah_north", label: "Al Sharqiyah North" },
  { value: "sharqiyah_south", label: "Al Sharqiyah South" },
  { value: "al_buraimi", label: "Al Buraimi" },
  { value: "al_dhahira", label: "Al Dhahirah" },
];

// Primary Courts mapping for Investment and Trade (Governorate -> Single Court)
const primaryCourts = {
  muscat: { value: "muscat", label: "Muscat" },
  dhofar: { value: "salalah", label: "Salalah" },
  al_dakhleiyah: { value: "nizwa", label: "Nizwa" },
  al_buraimi: { value: "al_buraimi", label: "Al Buraimi" },
  al_dhahira: { value: "ibri", label: "Ibri" },
  al_wusta: { value: "al_duqum", label: "Al Duqum" },
  musandam: { value: "khasab", label: "Khasab" },
  batina_north: { value: "sohar", label: "Sohar" },
  batina_south: { value: "al_rustaq", label: "Al Rustaq" },
  sharqiyah_north: { value: "ibra", label: "Ibra" },
  sharqiyah_south: { value: "sur", label: "Sur" },
};

// Appeal Courts mapping for Investment and Trade
const appealCourts = {
  muscat: { value: "muscat", label: "Muscat" },
  batina_south: { value: "muscat", label: "Muscat" },
  dhofar: { value: "salalah", label: "Salalah" },
  al_dakhleiyah: { value: "nizwa", label: "Nizwa" },
  al_dhahira: { value: "nizwa", label: "Nizwa" },
  al_wusta: { value: "nizwa", label: "Nizwa" },
  al_buraimi: { value: "sohar", label: "Sohar" },
  musandam: { value: "sohar", label: "Sohar" },
  batina_north: { value: "sohar", label: "Sohar" },
  sharqiyah_north: { value: "ibra", label: "Ibra" },
  sharqiyah_south: { value: "ibra", label: "Ibra" },
};

// Supreme Court (only Muscat)
const supremeCourt = { value: "muscat", label: "Muscat" };

// Court Portal (Qadha) - Primary Courts per Governorate (multiple courts)
const courtPortalPrimaryCourts = {
  muscat: [
    { value: "muscat", label: "Muscat" },
    { value: "al_amerat", label: "Al Amerat" },
    { value: "al_seeb", label: "Al Seeb" },
    { value: "qurayyat", label: "Qurayyat" },
  ],
  dhofar: [
    { value: "salalah", label: "Salalah" },
    { value: "thamrit", label: "Thamrit" },
  ],
  al_dakhleiyah: [
    { value: "nizwa", label: "Nizwa" },
    { value: "bahla", label: "Bahla" },
    { value: "samail", label: "Samail" },
    { value: "bidbid", label: "Bidbid" },
    { value: "izki", label: "Izki" },
    { value: "adam", label: "Adam" },
  ],
  batina_south: [
    { value: "al_rustaq", label: "Al Rustaq" },
    { value: "barka", label: "Barka" },
    { value: "wadi_al_maawel", label: "Wadi Al Maawel" },
    { value: "nakhal", label: "Nakhal" },
    { value: "al_suwaiq", label: "Al Suwaiq" },
  ],
  batina_north: [
    { value: "sohar", label: "Sohar" },
    { value: "saham", label: "Saham" },
    { value: "liwa", label: "Liwa" },
    { value: "shinas", label: "Shinas" },
    { value: "al_khaboura", label: "Al Khaboura" },
  ],
  sharqiyah_north: [
    { value: "ibra", label: "Ibra" },
    { value: "bediya", label: "Bediya" },
    { value: "al_mudhibi", label: "Al Mudhibi" },
    { value: "al_qabel", label: "Al Qabel" },
    { value: "samad_al_shan", label: "Samad Al Shan" },
    { value: "dama_w_taeyyin", label: "Dama w-Taeyyin" },
  ],
  sharqiyah_south: [
    { value: "sur", label: "Sur" },
    { value: "jaalan_bani_bou_ali", label: "Jaalan Bani Bou Ali" },
    { value: "jaalan_bani_bou_hassan", label: "Jaalan Bani Bou Hassan" },
    { value: "al_kamil_wal_wafi", label: "Al Kamil wal wafi" },
    { value: "massirah", label: "Massirah" },
  ],
  al_buraimi: [
    { value: "al_buraimi", label: "Al Buraimi" },
    { value: "mahdah", label: "Mahdah" },
  ],
  al_dhahira: [
    { value: "ibri", label: "Ibri" },
    { value: "yanqul", label: "Yanqul" },
    { value: "dhank", label: "Dhank" },
  ],
};

// Court Portal (Qadha) - Appeal Courts per Governorate (single court)
const courtPortalAppealCourts = {
  muscat: { value: "muscat", label: "Muscat" },
  dhofar: { value: "salalah", label: "Salalah" },
  al_dakhleiyah: { value: "nizwa", label: "Nizwa" },
  batina_south: { value: "al_rustaq", label: "Al Rustaq" },
  batina_north: { value: "sohar", label: "Sohar" },
  sharqiyah_north: { value: "ibra", label: "Ibra" },
  sharqiyah_south: { value: "sur", label: "Sur" },
  al_buraimi: { value: "al_buraimi", label: "Al Buraimi" },
  al_dhahira: { value: "ibri", label: "Ibri" },
};

// Wilayat (Districts) for Court Portal (Qadha) - Governorate wise
const wilayatByGovernorate = {
  muscat: [
    { value: "muscat", label: "Muscat" },
    { value: "al_amerat", label: "Al Amerat" },
    { value: "al_seeb", label: "Al Seeb" },
    { value: "qurayyat", label: "Qurayyat" },
    { value: "bawshar", label: "Bawshar" },
    { value: "mutrah", label: "Mutrah" },
  ],
  dhofar: [
    { value: "salalah", label: "Salalah" },
    { value: "thumrait", label: "Thumrait" },
  ],
  musandam: [
    { value: "khasab", label: "Khasab" },
    { value: "dibba", label: "Dibba" },
    { value: "bukha", label: "Bukha" },
    { value: "madha", label: "Madha" },
  ],
  al_buraimi: [
    { value: "al_buraimi", label: "Al Buraimi" },
  ],
  al_dakhleiyah: [
    { value: "nizwa", label: "Nizwa" },
    { value: "bahla", label: "Bahla" },
    { value: "manah", label: "Manah" },
    { value: "adam", label: "Adam" },
    { value: "izki", label: "Izki" },
    { value: "samail", label: "Samail" },
    { value: "bid_bid", label: "Bid Bid" },
  ],
  batina_north: [
    { value: "sohar", label: "Sohar" },
    { value: "shinas", label: "Shinas" },
    { value: "liwa", label: "Liwa" },
    { value: "saham", label: "Saham" },
    { value: "al_khabourah", label: "Al Khabourah" },
    { value: "al_suwaiq", label: "Al Suwaiq" },
  ],
  batina_south: [
    { value: "rustaq", label: "Rustaq" },
    { value: "nakhl", label: "Nakhl" },
    { value: "wadi_al_maawil", label: "Wadi Al Maawil" },
    { value: "barkaa", label: "Barkaa" },
    { value: "al_musannah", label: "Al Musannah" },
  ],
  sharqiyah_north: [
    { value: "ibra", label: "Ibra" },
    { value: "al_mudhaibi", label: "Al Mudhaibi" },
    { value: "bidiyah", label: "Bidiyah" },
    { value: "al_qabil", label: "Al Qabil" },
    { value: "wadi_bani_khalid", label: "Wadi Bani Khalid" },
    { value: "dima_wa_al_tayeen", label: "Dima Wa Al Tayeen" },
  ],
  sharqiyah_south: [
    { value: "sur", label: "Sur" },
    { value: "al_kamil_wal_wafi", label: "Al Kamil Wal Wafi" },
    { value: "jalan_bani_bu_hassan", label: "Jalan Bani Bu Hassan" },
    { value: "jalan_bani_bu_ali", label: "Jalan Bani Bu Ali" },
    { value: "masirah", label: "Masirah" },
  ],
  al_dhahira: [
    { value: "ibri", label: "Ibri" },
    { value: "yanqul", label: "Yanqul" },
    { value: "dhank", label: "Dhank" },
  ],
  al_wusta: [
    { value: "haima", label: "Haima" },
    { value: "mahout", label: "Mahout" },
    { value: "duqm", label: "Duqm" },
  ],
};

// Suspension reasons
const suspensionReasons = [
  { value: "client", label: "Client" },
  { value: "court", label: "Court" },
];

// Favorable options
const favorableOptions = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
];

// Against options (for Edit tab)
const againstOptions = [
  { value: "individual", label: "Individual" },
  { value: "company", label: "Is Company" },
  { value: "insurance", label: "Insurance" },
  { value: "bank", label: "Bank" },
  { value: "finance_com", label: "Finance com." },
];

// Registration options
const registrationOptions = [
  { value: "client", label: "Client" },
  { value: "defendant", label: "Defendant" },
];

// Nationality options (for Banks and Finance) - Order: Oman, Arab countries, Pakistan, India, Philippines, South Africa, then rest
const nationalityOptions = [
  // 1. Oman first
  { value: "oman", label: "Oman" },
  // 2. Arab countries
  { value: "uae", label: "UAE" },
  { value: "saudi", label: "Saudi Arabia" },
  { value: "kuwait", label: "Kuwait" },
  { value: "bahrain", label: "Bahrain" },
  { value: "qatar", label: "Qatar" },
  { value: "egypt", label: "Egypt" },
  { value: "jordan", label: "Jordan" },
  { value: "lebanon", label: "Lebanon" },
  { value: "syria", label: "Syria" },
  { value: "iraq", label: "Iraq" },
  { value: "yemen", label: "Yemen" },
  { value: "sudan", label: "Sudan" },
  { value: "morocco", label: "Morocco" },
  { value: "tunisia", label: "Tunisia" },
  { value: "algeria", label: "Algeria" },
  // 3. Pakistan
  { value: "pakistan", label: "Pakistan" },
  // 4. India
  { value: "india", label: "India" },
  // 5. Philippines
  { value: "philippines", label: "Philippines" },
  // 6. South Africa
  { value: "south_africa", label: "South Africa" },
  // 7. Rest of the countries
  { value: "bangladesh", label: "Bangladesh" },
  { value: "sri_lanka", label: "Sri Lanka" },
  { value: "nepal", label: "Nepal" },
  { value: "indonesia", label: "Indonesia" },
  { value: "malaysia", label: "Malaysia" },
  { value: "iran", label: "Iran" },
  { value: "turkey", label: "Turkey" },
  { value: "uk", label: "United Kingdom" },
  { value: "usa", label: "United States" },
  { value: "canada", label: "Canada" },
  { value: "australia", label: "Australia" },
  { value: "germany", label: "Germany" },
  { value: "france", label: "France" },
  { value: "china", label: "China" },
  { value: "japan", label: "Japan" },
  { value: "south_korea", label: "South Korea" },
  { value: "nigeria", label: "Nigeria" },
  { value: "kenya", label: "Kenya" },
  { value: "ethiopia", label: "Ethiopia" },
  { value: "tanzania", label: "Tanzania" },
];

// Recovery options (for Edit tab)
const recoveryOptions = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
];

// Upload Level options
const uploadLevelOptions = [
  { value: "primary", label: "Primary" },
  { value: "appeal", label: "Appeal" },
  { value: "supreme", label: "Supreme" },
  { value: "execution", label: "Execution" },
];

// Attachment Type options
const attachmentTypeOptions = [
  { value: "receipt", label: "Receipt" },
  { value: "our_memo", label: "Our Memo" },
  { value: "opponent_memo", label: "Opponent Memo" },
  { value: "experts_report", label: "Experts Report" },
  { value: "judgment", label: "Judgment" },
  { value: "poa", label: "POA" },
  { value: "other", label: "Other" },
];

// Defendant Deposit options
const defendantDepositOptions = [
  { value: "client_acc", label: "Client's account" },
  { value: "court_acc", label: "Court account" },
];

// Close Reason options
const closeReasonOptions = [
  { value: "settlement", label: "Settlement" },
  { value: "payments", label: "Payments" },
  { value: "others", label: "Others" },
];

// Mock clients list for dropdown
const clientsList = [
  { value: "ABC Holdings LLC", label: "ABC Holdings LLC" },
  { value: "XYZ Investments", label: "XYZ Investments" },
  { value: "Ali Mohammed", label: "Ali Mohammed" },
  { value: "Global Trade Co", label: "Global Trade Co" },
  { value: "Tech Ventures Ltd", label: "Tech Ventures Ltd" },
];

// Mock advisors list
const advisorsList = [
  { value: "advisor1", label: "Ahmed Al Balushi" },
  { value: "advisor2", label: "Mohammed Al Rashid" },
  { value: "advisor3", label: "Fatima Al Habsi" },
];

// Mock lawyers list
const lawyersList = [
  { value: "lawyer1", label: "Khalid Al Farsi" },
  { value: "lawyer2", label: "Sara Al Lawati" },
  { value: "lawyer3", label: "Omar Al Busaidi" },
];

// Mock file supervisors list
const fileSupervisorsList = [
  { value: "supervisor1", label: "Ali Al Hinai" },
  { value: "supervisor2", label: "Yusuf Al Kindi" },
  { value: "supervisor3", label: "Hamed Al Rawahi" },
];

// Mock execution officers list
const executionOfficersList = [
  { value: "officer1", label: "Salim Al Maskari" },
  { value: "officer2", label: "Nasser Al Jahwari" },
  { value: "officer3", label: "Tariq Al Siyabi" },
];

// Administrative options
const administrativeOptions = [
  { value: "admin1", label: "Administrative 1" },
  { value: "admin2", label: "Administrative 2" },
  { value: "admin3", label: "Administrative 3" },
];

// Case Type options for Edit tab - varies by File Stage
// Court Portal (Qadha) Case Types
const courtPortalCaseTypes = [
  { value: "civil", label: "Civil" },
  { value: "labour", label: "Labour" },
  { value: "criminal", label: "Criminal" },
  { value: "family_law", label: "Family Law" },
];

// Investment and Trade Case Types
const investmentTradeCaseTypes = [
  { value: "commercial_disputes", label: "Commercial Disputes" },
  { value: "investment_contracts", label: "Investment Contracts" },
  { value: "corporate_matters", label: "Corporate Matters" },
  { value: "banking_financial_operations", label: "Banking and Financial Operations" },
  { value: "intellectual_property", label: "Intellectual Property" },
  { value: "bankruptcy_arbitration", label: "Bankruptcy and Arbitration" },
  { value: "ecommerce_competition", label: "E-commerce and Competition" },
  { value: "ppp", label: "Public-Private Partnership - PPP" },
];

// Military judiciary Case Types - only Criminal
const militaryCaseTypes = [
  { value: "criminal", label: "CRIMINAL" },
];

// Military Execution Case Status options
const militaryExecutionStatusOptions = [
  { value: "opening_enforcement_file", label: "Opening of Enforcement file" },
  { value: "notice_execution_judgment", label: "Notice of Execution of Judgment" },
  { value: "travel_ban", label: "Travel Ban" },
  { value: "request_attachment_cr", label: "Request for Attachment of CR" },
  { value: "inquiry_enforcement_authorities", label: "Inquiry with Enforcement Authorities" },
  { value: "judicial_sale_real_property", label: "Judicial Sale of Real Property" },
  { value: "judicial_sale_moveable_assets", label: "Judicial Sale of Moveable Assets" },
  { value: "submission_arrest_order", label: "Submission of Arrest order" },
  { value: "notice_arrest_order", label: "Notice of Arrest order" },
  { value: "arrest_order_number_inquiry", label: "Arrest order Number Inquiry" },
  { value: "arrest_order_issued", label: "Arrest Order Issued" },
  { value: "temporary_stay_enforcement", label: "Temporary Stay of Enforcement" },
  { value: "recovery_executory_formula", label: "Recovery of the Executory Formula" },
  { value: "closure_enforcement_file", label: "Closure of Enforcement File" },
];

// Corporate Type options (when File Stage = Corporate)
const corporateTypeOptions = [
  { value: "legal_notice", label: "Legal Notice" },
  { value: "establishing_companies", label: "Establishing Companies" },
  { value: "arbition", label: "Arbition" },
  { value: "attend_association", label: "Attend Association" },
  { value: "writting_contracts", label: "Writting Contracts" },
  { value: "reviewing_contracts", label: "Reviewing Contracts" },
  { value: "legal_services", label: "Legal Services" },
];

// Corporate search options
const corporateSearchOptions = [
  { value: "by_name", label: "By Name" },
  { value: "by_subject", label: "By Subject" },
];

// Court Panel options (when Case Stage = Litigation)
const courtPanelOptions = [
  { value: "one_judge", label: "One Judge" },
  { value: "three_judge", label: "Three Judges" },
];

// Invoice add options
// Invoice description options
const invoiceDescriptionOptions = [
  { value: "court_expenses", label: "Court Expenses" },
  { value: "lawyer_fee", label: "Lawyer's Fee" },
];

const invoiceDetailsCourtExpenses = [
  { value: "registration_fees", label: "Registration fees" },
  { value: "translation", label: "Translation" },
  { value: "expert_fees", label: "Expert fees" },
  { value: "newspaper_publication", label: "Newspaper Publication" },
  { value: "oman_post_office", label: "Oman post office" },
  { value: "joinder", label: "Joinder" },
];

const invoiceDetailsLawyerFee = [
  { value: "1st_payment", label: "1st payment" },
  { value: "2nd_payment", label: "2nd payment" },
  { value: "3rd_payment", label: "3rd payment" },
  { value: "4th_payment", label: "4th payment" },
  { value: "full_fee", label: "Full fee" },
  { value: "balance_payment", label: "Balance payment" },
];

// Purpose options for "Issuing an invoice" task
const invoicePurposeOptions = [
  { value: "registration_fees", label: "Registration fees" },
  { value: "entry_fee", label: "Entry fee" },
  { value: "translation", label: "Translation" },
  { value: "newspaper", label: "Newspaper" },
  { value: "publication", label: "Publication" },
  { value: "expert_fees", label: "Expert fees" },
  { value: "receipt_of_judgment", label: "Receipt of Judgment" },
  { value: "bail", label: "Bail" },
  { value: "fine", label: "Fine" },
  { value: "transportation", label: "Transportation" },
  { value: "opening_of_execution", label: "Opening of execution" },
  { value: "reopening_of_execution", label: "Reopening of execution" },
  { value: "custodial_order", label: "Custodial order" },
  { value: "final_closing", label: "Final closing" },
];

export default function CaseDetail() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const { cases, addCase, updateCase, addHistory } = useLitigation();

  const isNewCase = id === "new";
  const currentIndex = isNewCase ? -1 : cases.findIndex((c) => c.id === parseInt(id));
  const caseData = !isNewCase && currentIndex !== -1 ? cases[currentIndex] : null;

  const goToPreviousCase = () => {
    if (currentIndex > 0) {
      navigate(`/litigation/${cases[currentIndex - 1].id}`);
    }
  };

  const goToNextCase = () => {
    if (currentIndex < cases.length - 1) {
      navigate(`/litigation/${cases[currentIndex + 1].id}`);
    }
  };

  const hasPrevious = !isNewCase && currentIndex > 0;
  const hasNext = !isNewCase && currentIndex < cases.length - 1;

  // Form state
  const [formData, setFormData] = useState({
    caseOption: searchParams.get("tab") || "edit",
    branch: "",
    fileStage: "",        // renamed from courtType
    caseLevel: "",
    caseClassification: "", // new field
    caseStage: "",        // renamed from caseStatus
    caseType: "",         // new field
    governorate: "",
    wilayat: "",
    court: "",
    caseNo: "",
    courtPanel: "", // Court panel type (when Case Stage is Litigation)
    enforcementNo: "", // Separate enforcement case number when case level is execution
    disputeNo: "", // Separate dispute case number when classification is dispute
    // Different Panel fields (when case level is *_different_panel)
    differentPanelNo: "",
    differentPanelCode: "",
    // Dispute level fields (when case level is *_dispute)
    disputeLevelNo: "",
    disputeLevelCode: "",
    caseSubStage: "",     // renamed from caseStage (the detailed stage)
    beforeLitigationStatus: "", // shows when fileStage = "before_court"
    beforeLitigationNo: "", // {Status} No. for before_court
    beforeLitigationCaseStatus: "", // Case Status for before_court
    disputeLevel: "", // For Execution + Registration - Primary/Appeal/Supreme (Doc13)
    // Corporate fields (when fileStage = "corporate")
    corporateType: "",
    corporateSearch: "",
    referenceNo: "",
    // Stage-specific fields
    registrationDate: "", // DATE field for registration stage
    reason: "",
    nextSessionDate: "",
    sessionRollTime: "",
    followDate: "",
    generalTask: "follow_ups", // Auto-set to Follow Ups when Case Status selected
    courtNotes: "",
    taskFileLevel: "", // File Level for task form
    taskType: "", // Task dropdown value
    firstEmailDate: "", // First Email Date for tasks
    taskInvoiceFileStage: "",
    taskInvoiceCaseLevel: "",
    taskInvoiceCaseClassification: "",
    taskInvoicePurpose: "",
    taskInvoiceFileReturnsTo: "",
    statusDate: new Date().toISOString().split('T')[0], // Auto-set to today, not editable
    statusCount: 0, // Auto-increment counter
    caseLevelChangedDate: new Date().toISOString().split('T')[0], // Track when case level was changed
    caseClassificationChangedDate: new Date().toISOString().split('T')[0], // Track when case classification was changed
    caseStageChangedDate: new Date().toISOString().split('T')[0], // Track when case stage was changed
    caseStatusChangedDate: new Date().toISOString().split('T')[0], // Track when case status was changed
    judgmentDate: "",
    favorable: "",
    judgmentReceiptDate: "",
    primarySentence: "",
    notes: "",
    // Update fields (persist across sessions)
    updateDate: "",
    update: "",
    // Edit tab fields (Basic tab)
    clientType: "", // Banks and Finance, Corporate, Individual
    receivedDate: new Date().toISOString().split('T')[0],
    editClient: "",
    opponent: "",
    opponentArabic: "",
    editRegistration: "",
    against: "",
    nationality: "", // For Banks and Finance
    reference: "",
    advisor: "",
    lawyer: "",
    fileSupervisor: "",
    executionOfficer: "",
    accountant: "",
    administrative: "",
    editCaseType: "",
    supremeClaimSummary: "",
    recovery: "",
    recoveryClaimAmount: "", // Claim Amount when Recovery = Yes (non-Banks)
    totalAmount: "", // For Banks and Finance
    interest: "", // For Banks and Finance
    other: "", // For Banks and Finance
    // Upload tab fields
    uploadDate: "",
    uploadLevel: "",
    attachmentType: "",
    subject: "",
    // Related file tab fields
    relatedFileStage: "",
    relatedCaseLevel: "",
    relatedCaseType: "",
    relatedCaseClassification: "",
    relatedCaseStage: "",
    relatedCaseStatus: "",
    relatedUpdateDate: "",
    relatedUpdate: "",
    relatedNextSession: "",
    // Deposit tab fields
    defendantDeposit: "",
    depositDate: "",
    depositAmount: "",
    requestDate: "",
    courtTransferDate: "",
    // Close tab fields
    closeDate: "",
    closeReason: "",
    closeType: "",
    closeFormDate: "",
    closeNote: "",
    closeReasonFor: "",
    closeTask: "",
    closeFollowDate: "",
    closeAccountant: "",
    closeNewDate: "",
    closeClaimAmount: "",
    closeUpdateDate: "",
    closeUpdate: "",
    // Invoice tab fields
    addInvoice: "", // yes, p s
    invoiceDate: "",
    invoiceClaimAmount: "",
    invoiceReferenceNumber: "",
    invoiceExpectedFees: "",
    invoiceFileStage: "",
    invoiceCaseLevel: "",
    invoiceDescription: "",
    invoiceDetails: "",
    invoiceExplanation: "",
    invoiceAmount: "",
    invoiceVAT: "",
    invoiceTotalAmount: "",
    invoiceRemarks: "",
    invoiceStatus: "",
    invoicePaymentDate: "",
    invoicePaymentMethod: "",
  });

  // Upload files list state
  const [uploadFiles, setUploadFiles] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);

  // General tab uploaded files state
  const [generalUploadedFiles, setGeneralUploadedFiles] = useState([]);

  // Track if Judgment was ever selected from Case Status dropdown
  const [judgmentUnlocked, setJudgmentUnlocked] = useState(false);

  // Deposits list state
  const [deposits, setDeposits] = useState([]);

  // Tasks list state
  const [tasks, setTasks] = useState([]);

  // Close records state
  const [closeRecords, setCloseRecords] = useState([]);

  // Invoice records state
  const [invoiceRecords, setInvoiceRecords] = useState([]);
  const [showInvoiceForm, setShowInvoiceForm] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState(false);
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [showRelatedFileForm, setShowRelatedFileForm] = useState(false);
  const [relatedFiles, setRelatedFiles] = useState([]);
  const [relatedFormData, setRelatedFormData] = useState({
    fileStage: "", caseLevel: "", caseClassification: "", caseStage: "", caseType: "",
    governorate: "", wilayat: "", court: "", caseNo: "", courtPanel: "",
    enforcementNo: "", disputeNo: "", differentPanelNo: "", differentPanelCode: "",
    disputeLevelNo: "", disputeLevelCode: "", caseSubStage: "",
    beforeLitigationStatus: "", beforeLitigationNo: "", beforeLitigationCaseStatus: "",
    disputeLevel: "", corporateType: "", corporateSearch: "", referenceNo: "",
    registrationDate: "", reason: "", nextSessionDate: "", sessionRollTime: "",
    followDate: "", generalTask: "follow_ups", courtNotes: "",
    statusDate: new Date().toISOString().split('T')[0], statusCount: 0,
    caseLevelChangedDate: new Date().toISOString().split('T')[0],
    caseClassificationChangedDate: new Date().toISOString().split('T')[0],
    caseStageChangedDate: new Date().toISOString().split('T')[0],
    caseStatusChangedDate: new Date().toISOString().split('T')[0],
    judgmentDate: "", favorable: "", judgmentReceiptDate: "", primarySentence: "",
    notes: "", updateDate: "", update: "", closeReason: "",
  });
  const [relatedUploadedFiles, setRelatedUploadedFiles] = useState([]);
  const [showRelatedOthersConfirm, setShowRelatedOthersConfirm] = useState(false);
  const [showDepositForm, setShowDepositForm] = useState(false);
  const [showCloseNewForm, setShowCloseNewForm] = useState(false);
  const [showExpenseForm, setShowExpenseForm] = useState(false);

  // Expenses state
  const [expenses, setExpenses] = useState([]);
  const [expenseForm, setExpenseForm] = useState({
    fileStage: "",
    caseLevel: "",
    caseType: "",
    caseClassification: "",
    expensesType: "",
    payTo: "",
    requestTypeDetail: "",
    amount: "",
    attachment: null,
    note: "",
  });

  // Request/Judgment state
  const [judgmentRequests, setJudgmentRequests] = useState([]);
  const [judgmentRequestForm, setJudgmentRequestForm] = useState({
    level: "",
    requestText: "",
    rulingText: "",
    judgmentDate: "",
    judgmentReceive: "",
    attachment: null,
  });
  const [selectedJudgmentRequest, setSelectedJudgmentRequest] = useState(null);
  const [editingJudgmentId, setEditingJudgmentId] = useState(null);
  const [showJudgmentForm, setShowJudgmentForm] = useState(false);

  // Confirmation dialog state for Close tab
  const [showOthersConfirm, setShowOthersConfirm] = useState(false);

  // Save success message state
  const [saveMessage, setSaveMessage] = useState("");

  // File input handler
  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
    }
  };

  // Remove uploaded file
  const removeUploadedFile = (fileId) => {
    setGeneralUploadedFiles(prev => prev.filter(f => f.id !== fileId));
  };

  // Calculate days remaining until a target date (for countdown timer)
  const getDaysRemaining = (targetDate) => {
    if (!targetDate) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(targetDate);
    target.setHours(0, 0, 0, 0);
    const diffTime = target - today;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  // Sync caseOption tab whenever URL search params change (e.g. after navigate)
  useEffect(() => {
    const tabFromUrl = searchParams.get("tab");
    if (tabFromUrl) {
      setFormData((prev) => ({ ...prev, caseOption: tabFromUrl }));
    }
  }, [searchParams]);

  // Load all relevant fields from case data when component mounts or case changes
  useEffect(() => {
    if (!isNewCase && caseData) {
      setFormData((prev) => ({
        ...prev,
        clientType: caseData.client_type || prev.clientType,
        receivedDate: caseData.received_date || prev.receivedDate,
        editClient: caseData.client || prev.editClient,
        opponent: caseData.opponent || prev.opponent,
        against: caseData.registration || prev.against, // "client" or "defendant"
        notes: caseData.note || prev.notes,
      }));
    }
  }, [caseData, isNewCase]);

  // Auto-set Muscat for Supreme Court (including different panel/dispute variants) and Military Courts
  useEffect(() => {
    if (formData.caseLevel === "supreme" || formData.caseLevel === "supreme_different_panel" || formData.caseLevel === "supreme_dispute") {
      setFormData((prev) => ({
        ...prev,
        governorate: "muscat",
        court: "muscat_supreme",
      }));
    }
  }, [formData.caseLevel]);

  // Auto-set Task based on Case Stage / Case Status
  useEffect(() => {
    if (formData.caseStage === "registration" && formData.generalTask !== "registration") {
      setFormData((prev) => ({ ...prev, generalTask: "registration" }));
    }
  }, [formData.caseStage]);

  useEffect(() => {
    if (formData.caseSubStage === "transfer_to_court" && formData.generalTask !== "court_system") {
      setFormData((prev) => ({ ...prev, generalTask: "court_system" }));
    }
  }, [formData.caseSubStage]);


  const handleSelectChange = (name, value) => {
    setFormData((prev) => {
      const newData = { ...prev, [name]: value };

      // Reset dependent fields
      // Note: caseOption change should NOT reset General tab fields like fileStage, caseLevel etc.
      // Those fields are independent and should persist when switching tabs
      // But close any open "New" forms when navigating between tabs
      if (name === "caseOption") {
        setShowTaskForm(false);
        setShowDepositForm(false);
        setShowRelatedFileForm(false);
        setShowExpenseForm(false);
        setShowCloseNewForm(false);
      }
      if (name === "fileStage") {
        newData.caseLevel = "";
        newData.caseClassification = "";
        newData.caseStage = "";
        newData.caseType = "";
        newData.wilayat = "";
        newData.caseNo = "";
        newData.enforcementNo = "";
        newData.disputeNo = "";
        newData.caseSubStage = "";
        newData.reason = "";
        newData.nextSessionDate = "";
        newData.sessionRollTime = "";
        newData.followDate = "";
        newData.judgmentDate = "";
        newData.favorable = "";
        newData.judgmentReceiptDate = "";
        newData.primarySentence = "";
        newData.notes = "";
        // Military - auto-set Muscat governorate and court, and fix classification to Lawsuit
        if (value === "military") {
          newData.governorate = "muscat";
          newData.court = "muscat";
          newData.caseClassification = "lawsuit";
        } else {
          newData.governorate = "";
          newData.court = "";
        }
      }
      if (name === "caseLevel") {
        // When File Stage is "before_court", sync caseLevel to beforeLitigationStatus
        if (prev.fileStage === "before_court") {
          newData.beforeLitigationStatus = value;
          newData.governorate = "";
          newData.wilayat = "";
          newData.court = "";
          newData.beforeLitigationNo = "";
          newData.beforeLitigationCaseStatus = "";
          newData.caseLevelChangedDate = new Date().toISOString().split('T')[0];
        } else {
          // Note: caseClassification and caseType are NOT reset here - they persist across level changes
          newData.caseStage = "";
          // Don't reset governorate/court for supreme (including different panel/dispute variants) or military - they are auto-set to Muscat
          const isMilitaryStage = prev.fileStage === "military";
          const isSupremeLevel = value === "supreme" || value === "supreme_different_panel" || value === "supreme_dispute";
          if (!isSupremeLevel && !isMilitaryStage) {
            newData.governorate = "";
            newData.wilayat = "";
            newData.court = "";
          }
          newData.caseNo = "";
          newData.enforcementNo = "";
          newData.disputeNo = "";
          newData.caseSubStage = "";
          newData.disputeLevel = "";
          newData.reason = "";
          newData.nextSessionDate = "";
          newData.sessionRollTime = "";
          newData.followDate = "";
          newData.judgmentDate = "";
          newData.favorable = "";
          newData.judgmentReceiptDate = "";
          newData.primarySentence = "";
          newData.notes = "";
          // Reset case level changed date counter
          newData.caseLevelChangedDate = new Date().toISOString().split('T')[0];
        }
      }
      if (name === "caseClassification") {
        // Reset case classification changed date counter
        newData.caseClassificationChangedDate = new Date().toISOString().split('T')[0];
        newData.caseStage = "";
        newData.caseSubStage = "";
        newData.beforeLitigationStatus = "";
        newData.disputeNo = "";
        newData.reason = "";
        newData.nextSessionDate = "";
        newData.sessionRollTime = "";
        newData.followDate = "";
        newData.judgmentDate = "";
        newData.favorable = "";
        newData.judgmentReceiptDate = "";
        newData.primarySentence = "";
        newData.notes = "";

        // For Execution level: auto-select "active_execution" for Lawsuit/Orders/Grievance/etc. (not Dispute or Temporary File)
        if (prev.caseLevel === "execution" && value !== "dispute" && value !== "temporary_file") {
          newData.caseStage = "active_execution";
        }
      }
      if (name === "caseStage") {
        newData.caseSubStage = "";
        newData.disputeLevel = "";
        newData.reason = "";
        newData.nextSessionDate = "";
        newData.sessionRollTime = "";
        newData.followDate = "";
        newData.judgmentDate = "";
        newData.favorable = "";
        newData.judgmentReceiptDate = "";
        newData.primarySentence = "";
        newData.notes = "";
        // Reset case stage changed date counter
        newData.caseStageChangedDate = new Date().toISOString().split('T')[0];
        // Auto-set task for Registration stage
        if (value === "registration") {
          newData.generalTask = "registration";
        }
        // Auto-set task for Close stage
        if (value === "close") {
          newData.generalTask = "checking_the_closure";
        }
      }
      // Reset wilayat and court when governorate changes
      if (name === "governorate") {
        newData.wilayat = "";
        newData.court = "";
      }
      if (name === "caseSubStage") {
        // For Dispute flow, don't reset disputeLevel as it's part of the flow
        const isDisputeCase = prev.caseClassification === "dispute";

        if (!isDisputeCase) {
          newData.disputeLevel = "";
        }
        newData.reason = "";
        newData.nextSessionDate = "";
        newData.sessionRollTime = "";
        newData.followDate = "";
        newData.judgmentDate = "";
        newData.favorable = "";
        newData.judgmentReceiptDate = "";
        newData.primarySentence = "";
        newData.notes = "";
        // Auto-set status date and increment counter when Case Status changes
        // Reset case status changed date counter
        newData.caseStatusChangedDate = new Date().toISOString().split('T')[0];
        if (value) {
          newData.statusDate = new Date().toISOString().split('T')[0];
          newData.statusCount = (prev.statusCount || 0) + 1;
        }
        // Unlock Judgment sidebar option when "judgment" is selected from Case Status
        if (value === "judgment") {
          setJudgmentUnlocked(true);
        }
        // Auto-set Task based on Case Status selection
        const caseStatusToTaskMap = {
          "transfer_to_court": "court_system",
          "response_to_lawsuit": "response_memo",
          "comment_on_lawsuit": "response_memo",
          "court_hearing": "all",
          "online_hearing": "all",
          "case_suspension": "court_system",
          "final_hearing": "court_system",
          "judgment": "court_system",
          // Registration stage options
          "review_documents": "follow_ups",
          "request_additional_documents": "follow_ups",
          "translate_documents": "follow_ups",
          "advisor_approval": "follow_ups",
          "client_approval": "follow_ups",
          "court_review": "follow_ups",
          "payment": "follow_ups",
          "court_notes": "follow_ups",
          "schedule_hearing": "follow_ups",
          // Post Judgement stage options
          "receipt_of_judgment": "follow_ups",
          "judgment_correction": "follow_ups",
          "judgment_notification": "follow_ups",
          "appeal_period_begins": "follow_ups",
          "judgment_seal": "follow_ups",
          "request_for_documents": "follow_ups",
          "non_execution_of_judgment": "follow_ups",
          // Active Execution stage options
          "open_enforcement": "follow_ups",
          "enforcement_no": "follow_ups",
          "announce_enforcement": "follow_ups",
          "announcement_completed": "follow_ups",
          "travel_ban": "follow_ups",
          "cr_attachment": "follow_ups",
          "inquiry_request": "follow_ups",
          "inquiry_stage": "follow_ups",
          "await_bank_reply": "follow_ups",
          "imprisonment_request": "follow_ups",
          "imprisonment_no": "follow_ups",
          "announce_vehicle_surrender": "follow_ups",
          "imprisonment_order_issued": "follow_ups",
          "surrender_effective": "follow_ups",
          "vehicle_sale": "follow_ups",
          "real_estate_sale": "follow_ups",
          "temporary_suspension": "follow_ups",
          "start_closure": "follow_ups",
        };
        newData.generalTask = caseStatusToTaskMap[value] || "follow_ups";
      }

      // Auto-set court when governorate changes based on level and file stage
      if (name === "governorate" && value) {
        const isCourtPortalStage = prev.fileStage === "court_portal";
        const isMilitaryStage = prev.fileStage === "military";

        // Military - always Muscat
        if (isMilitaryStage) {
          newData.court = "muscat";
        }
        // Court Portal - auto-set only for appeal (including different panel/dispute variants) (primary has dropdown)
        else if (isCourtPortalStage) {
          if (prev.caseLevel === "appeal" || prev.caseLevel === "appeal_different_panel" || prev.caseLevel === "appeal_dispute") {
            const court = courtPortalAppealCourts[value];
            newData.court = court ? court.value : "";
          }
          // For primary/execution in Court Portal, don't auto-set (user will select from dropdown)
        }
        // Investment and Trade - auto-set for all levels
        else {
          if (prev.caseLevel === "primary" || prev.caseLevel === "primary_different_panel" || prev.caseLevel === "primary_dispute" || prev.caseLevel === "execution") {
            const court = primaryCourts[value];
            newData.court = court ? court.value : "";
          } else if (prev.caseLevel === "appeal" || prev.caseLevel === "appeal_different_panel" || prev.caseLevel === "appeal_dispute") {
            const court = appealCourts[value];
            newData.court = court ? court.value : "";
          }
        }
      }

      // Auto-set Muscat when disputeLevel = supreme
      if (name === "disputeLevel" && value === "supreme") {
        newData.governorate = "muscat";
        newData.court = "muscat";
      }

      return newData;
    });
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  // Related file form handlers - mirrors the main handleSelectChange/handleChange but for relatedFormData
  const relatedHandleChange = (e) => {
    const { name, value } = e.target;
    setRelatedFormData((prev) => ({ ...prev, [name]: value }));
  };

  const relatedHandleSelectChange = (name, value) => {
    setRelatedFormData((prev) => {
      const newData = { ...prev, [name]: value };

      if (name === "fileStage") {
        newData.caseLevel = "";
        newData.caseClassification = "";
        newData.caseStage = "";
        newData.caseType = "";
        newData.wilayat = "";
        newData.caseNo = "";
        newData.enforcementNo = "";
        newData.disputeNo = "";
        newData.caseSubStage = "";
        newData.reason = "";
        newData.nextSessionDate = "";
        newData.sessionRollTime = "";
        newData.followDate = "";
        newData.judgmentDate = "";
        newData.favorable = "";
        newData.judgmentReceiptDate = "";
        newData.primarySentence = "";
        newData.notes = "";
        if (value === "military") {
          newData.governorate = "muscat";
          newData.court = "muscat";
          newData.caseClassification = "lawsuit";
        } else {
          newData.governorate = "";
          newData.court = "";
        }
      }
      if (name === "caseLevel") {
        if (prev.fileStage === "before_court") {
          newData.beforeLitigationStatus = value;
          newData.governorate = "";
          newData.wilayat = "";
          newData.court = "";
          newData.beforeLitigationNo = "";
          newData.beforeLitigationCaseStatus = "";
          newData.caseLevelChangedDate = new Date().toISOString().split('T')[0];
        } else {
          newData.caseStage = "";
          const isMilitaryStage = prev.fileStage === "military";
          const isSupLevel = value === "supreme" || value === "supreme_different_panel" || value === "supreme_dispute";
          if (!isSupLevel && !isMilitaryStage) {
            newData.governorate = "";
            newData.wilayat = "";
            newData.court = "";
          }
          newData.caseNo = "";
          newData.enforcementNo = "";
          newData.disputeNo = "";
          newData.caseSubStage = "";
          newData.disputeLevel = "";
          newData.reason = "";
          newData.nextSessionDate = "";
          newData.sessionRollTime = "";
          newData.followDate = "";
          newData.judgmentDate = "";
          newData.favorable = "";
          newData.judgmentReceiptDate = "";
          newData.primarySentence = "";
          newData.notes = "";
          newData.caseLevelChangedDate = new Date().toISOString().split('T')[0];
        }
      }
      if (name === "caseClassification") {
        newData.caseClassificationChangedDate = new Date().toISOString().split('T')[0];
        newData.caseStage = "";
        newData.caseSubStage = "";
        newData.beforeLitigationStatus = "";
        newData.disputeNo = "";
        newData.reason = "";
        newData.nextSessionDate = "";
        newData.sessionRollTime = "";
        newData.followDate = "";
        newData.judgmentDate = "";
        newData.favorable = "";
        newData.judgmentReceiptDate = "";
        newData.primarySentence = "";
        newData.notes = "";
        if (prev.caseLevel === "execution" && value !== "dispute" && value !== "temporary_file") {
          newData.caseStage = "active_execution";
        }
      }
      if (name === "caseStage") {
        newData.caseSubStage = "";
        newData.disputeLevel = "";
        newData.reason = "";
        newData.nextSessionDate = "";
        newData.sessionRollTime = "";
        newData.followDate = "";
        newData.judgmentDate = "";
        newData.favorable = "";
        newData.judgmentReceiptDate = "";
        newData.primarySentence = "";
        newData.notes = "";
        newData.caseStageChangedDate = new Date().toISOString().split('T')[0];
        if (value === "registration") {
          newData.generalTask = "registration";
        }
        if (value === "close") {
          newData.generalTask = "checking_the_closure";
        }
      }
      if (name === "governorate") {
        newData.wilayat = "";
        newData.court = "";
      }
      if (name === "caseSubStage") {
        const isDisputeCase = prev.caseClassification === "dispute";
        if (!isDisputeCase) {
          newData.disputeLevel = "";
        }
        newData.reason = "";
        newData.nextSessionDate = "";
        newData.sessionRollTime = "";
        newData.followDate = "";
        newData.judgmentDate = "";
        newData.favorable = "";
        newData.judgmentReceiptDate = "";
        newData.primarySentence = "";
        newData.notes = "";
        newData.caseStatusChangedDate = new Date().toISOString().split('T')[0];
        if (value) {
          newData.statusDate = new Date().toISOString().split('T')[0];
          newData.statusCount = (prev.statusCount || 0) + 1;
        }
        const caseStatusToTaskMap = {
          "transfer_to_court": "court_system",
          "response_to_lawsuit": "response_memo",
          "comment_on_lawsuit": "response_memo",
          "court_hearing": "all",
          "online_hearing": "all",
          "case_suspension": "court_system",
          "final_hearing": "court_system",
          "judgment": "court_system",
          "review_documents": "follow_ups",
          "request_additional_documents": "follow_ups",
          "translate_documents": "follow_ups",
          "advisor_approval": "follow_ups",
          "client_approval": "follow_ups",
          "court_review": "follow_ups",
          "payment": "follow_ups",
          "court_notes": "follow_ups",
          "schedule_hearing": "follow_ups",
          "receipt_of_judgment": "follow_ups",
          "judgment_correction": "follow_ups",
          "judgment_notification": "follow_ups",
          "appeal_period_begins": "follow_ups",
          "judgment_seal": "follow_ups",
          "request_for_documents": "follow_ups",
          "non_execution_of_judgment": "follow_ups",
          "open_enforcement": "follow_ups",
          "enforcement_no": "follow_ups",
          "announce_enforcement": "follow_ups",
          "announcement_completed": "follow_ups",
          "travel_ban": "follow_ups",
          "cr_attachment": "follow_ups",
          "inquiry_request": "follow_ups",
          "inquiry_stage": "follow_ups",
          "await_bank_reply": "follow_ups",
          "imprisonment_request": "follow_ups",
          "imprisonment_no": "follow_ups",
          "announce_vehicle_surrender": "follow_ups",
          "imprisonment_order_issued": "follow_ups",
          "surrender_effective": "follow_ups",
          "vehicle_sale": "follow_ups",
          "real_estate_sale": "follow_ups",
          "temporary_suspension": "follow_ups",
          "start_closure": "follow_ups",
        };
        newData.generalTask = caseStatusToTaskMap[value] || "follow_ups";
      }
      if (name === "governorate" && value) {
        const isCourtPortalStage = prev.fileStage === "court_portal";
        const isMilitaryStage = prev.fileStage === "military";
        if (isMilitaryStage) {
          newData.court = "muscat";
        } else if (isCourtPortalStage) {
          if (prev.caseLevel === "appeal" || prev.caseLevel === "appeal_different_panel" || prev.caseLevel === "appeal_dispute") {
            const court = courtPortalAppealCourts[value];
            newData.court = court ? court.value : "";
          }
        } else {
          if (prev.caseLevel === "primary" || prev.caseLevel === "primary_different_panel" || prev.caseLevel === "primary_dispute" || prev.caseLevel === "execution") {
            const court = primaryCourts[value];
            newData.court = court ? court.value : "";
          } else if (prev.caseLevel === "appeal" || prev.caseLevel === "appeal_different_panel" || prev.caseLevel === "appeal_dispute") {
            const court = appealCourts[value];
            newData.court = court ? court.value : "";
          }
        }
      }
      if (name === "disputeLevel" && value === "supreme") {
        newData.governorate = "muscat";
        newData.court = "muscat";
      }

      return newData;
    });
  };

  const removeRelatedUploadedFile = (fileId) => {
    setRelatedUploadedFiles(prev => prev.filter(f => f.id !== fileId));
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    // New case creation
    if (isNewCase) {
      const newCase = addCase({
        received_date: formData.receivedDate,
        branch: formData.branch,
        client_type: formData.clientType,
        client: formData.editClient,
        opponent_english: formData.opponent,
        opponent_arabic: formData.opponentArabic,
        registration: formData.editRegistration,
      });
      navigate(`/litigation/${newCase.id}?tab=general`);
      return;
    }

    // Create history entry with current form data
    const historyEntry = {
      update_date: formData.updateDate || new Date().toISOString().split("T")[0],
      court_name: formData.fileStage === "investment_trade" ? "Investment and Trade"
        : formData.fileStage === "court_portal" ? "Court Portal (Qadha)"
        : formData.fileStage === "military" ? "Military Judiciary"
        : formData.fileStage === "corporate" ? "Corporate"
        : formData.fileStage || "",
      court_location: formData.court || formData.governorate || "",
      level: formData.caseLevel === "primary" ? "Primary"
        : formData.caseLevel === "appeal" ? "Appeal"
        : formData.caseLevel === "supreme" ? "Supreme"
        : formData.caseLevel === "execution" ? "Execution"
        : formData.caseLevel === "primary_different_panel" ? "Primary (Different Panel)"
        : formData.caseLevel === "appeal_different_panel" ? "Appeal (Different Panel)"
        : formData.caseLevel === "supreme_different_panel" ? "Supreme (Different Panel)"
        : formData.caseLevel === "primary_dispute" ? "Primary (Dispute)"
        : formData.caseLevel === "appeal_dispute" ? "Appeal (Dispute)"
        : formData.caseLevel === "supreme_dispute" ? "Supreme (Dispute)"
        : formData.caseLevel || "",
      case_no: formData.caseNo || "",
      update_notes: formData.update || "",
      next_date: formData.nextSessionDate || "-",
      follow_date: formData.followDate || "-",
      attachment: generalUploadedFiles.length > 0 ? generalUploadedFiles.map(f => f.name).join(", ") : null,
    };

    // Only add to history if there's meaningful data
    if (historyEntry.update_date && (historyEntry.court_name || historyEntry.update_notes)) {
      addHistory(id, historyEntry);
      setSaveMessage("History saved successfully!");
    } else {
      setSaveMessage("Case saved!");
    }

    // Map caseStage to list stage value
    const stageMap = {
      registration: "Registration",
      running_cases: "Litigation",
      post_judgement: "Post Judgement",
      active_execution: "Active Execution",
      close: "Close",
    };

    // Save note and update stage/status in case data
    updateCase(parseInt(id), {
      note: formData.notes || "",
      file_stage: historyEntry.court_name || undefined,
      court_location: historyEntry.court_location || undefined,
      level: historyEntry.level || undefined,
      case_no: historyEntry.case_no || undefined,
      next_date: historyEntry.next_date || undefined,
      follow_date: historyEntry.follow_date || undefined,
      ...(formData.caseStage ? { stage: stageMap[formData.caseStage] || formData.caseStage } : {}),
      ...(formData.caseSubStage ? { case_status: [...litigationStageOptions, ...registrationStageOptions, ...postJudgementStageOptions, ...executionStageOptions, ...courtPortalRegistrationOptions, ...beforeCourtCaseStatusOptions, ...beforeLitigationStageOptions].find(o => o.value === formData.caseSubStage)?.label || formData.caseSubStage.split("_").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ") } : {}),
    });

    // Auto-create task from File Data if Task is filled
    const autoDate = formData.followDate || formData.nextSessionDate || "";
    if (formData.generalTask) {
      const isDuplicate = tasks.some(t =>
        t.task === formData.generalTask &&
        t.followDate === autoDate &&
        t.caseStage === formData.caseStage &&
        t.caseStatus === formData.caseSubStage
      );
      if (!isDuplicate) {
        setTasks(prev => [...prev, {
          id: Date.now(),
          taskType: "",
          task: formData.generalTask,
          followDate: autoDate,
          note: formData.notes || "",
          caseLevel: formData.caseLevel || "",
          caseStage: formData.caseStage || "",
          caseStatus: formData.caseSubStage || "",
        }]);
      }
    }

    // Clear message after 3 seconds
    setTimeout(() => setSaveMessage(""), 3000);

    console.log("Saving case:", formData);
  };

  // Visibility logic (updated for new field names)
  // Hide Case Level for Corporate and Before court file stages
  const showCaseLevel = formData.fileStage !== "" && formData.fileStage !== "corporate";

  // Before court - simplified form
  const isBeforeCourt = formData.fileStage === "before_court";

  // Military judiciary - auto Muscat (disabled governorate and court)
  const isMilitary = formData.fileStage === "military";

  // Military + Execution: Skip Case Classification, Case Stage - go directly to Governorate/Court/Case Status
  const isMilitaryExecution = isMilitary && formData.caseLevel === "execution";

  const showCaseClassification = showCaseLevel && formData.caseLevel && formData.caseType && !isMilitaryExecution;

  // Different Panel and Dispute levels
  const isDifferentPanelOrDispute = formData.caseLevel === "primary_different_panel" || formData.caseLevel === "appeal_different_panel" || formData.caseLevel === "supreme_different_panel" || formData.caseLevel === "primary_dispute" || formData.caseLevel === "appeal_dispute" || formData.caseLevel === "supreme_dispute";

  // Base level helpers - treat different panel/dispute variants as their base level
  const isPrimaryLevel = formData.caseLevel === "primary" || formData.caseLevel === "primary_different_panel" || formData.caseLevel === "primary_dispute";
  const isAppealLevel = formData.caseLevel === "appeal" || formData.caseLevel === "appeal_different_panel" || formData.caseLevel === "appeal_dispute";
  const isSupremeLevel = formData.caseLevel === "supreme" || formData.caseLevel === "supreme_different_panel" || formData.caseLevel === "supreme_dispute";
  // Case Stage only shows after Case Classification is selected
  const showCaseStage = showCaseClassification && formData.caseClassification;

  // Registration stage - skip all fields, go directly to Case Status
  // Post Judgement & Litigation - show Governorate, Court, Case No, then Case Status
  const isRegistrationStage = formData.caseStage === "registration";

  // Special Dispute Registration flow: when Case Level is Primary/Appeal/Supreme (including different panel/dispute variants) + Case Classification is Dispute + Case Stage is Registration
  // Show: Governorate → Court Level → Court Location → Dispute Number → Case Status
  const isDisputeRegistration = isRegistrationStage &&
    (isPrimaryLevel || isAppealLevel || isSupremeLevel) &&
    formData.caseClassification === "dispute";

  // Close stage - show Close Date and Reason for fields
  const isCloseStage = formData.caseStage === "close";

  // Case Type shown in General tab after Case Level
  // For Military Execution: show Governorate fields directly after Case Level
  // When Close stage is selected, hide all fields after Close Date and Reason for
  // For Dispute Registration: show Governorate fields
  const showGovernorateFields = isMilitaryExecution
    ? (showCaseLevel && formData.caseLevel && !isCloseStage)
    : isDisputeRegistration
      ? (showCaseStage && formData.caseStage && !isCloseStage)
      : (showCaseStage && formData.caseStage && !isRegistrationStage && !isCloseStage);

  // Dispute Registration: show Case Status after Governorate → Court Level → Court Location are filled (Dispute Number is optional)
  const showDisputeRegistrationCaseStatus = isDisputeRegistration && formData.governorate && formData.disputeLevel && formData.court;

  const showCaseSubStage = isBeforeCourt
    ? (formData.caseLevel && formData.caseStage && !isCloseStage)
    : isDisputeRegistration
      ? showDisputeRegistrationCaseStatus
      : isRegistrationStage
        ? (showCaseStage && !isCloseStage)
        : (isMilitaryExecution ? (showGovernorateFields && formData.governorate && !isCloseStage) : (showGovernorateFields && formData.governorate && !isCloseStage));

  // Corporate - shows when File Stage = "Corporate"
  const isCorporate = formData.fileStage === "corporate";

  // Stage-specific visibility (for caseSubStage) - Litigation Case Status options
  const isTransferToCourt = formData.caseSubStage === "transfer_to_court";
  const isOnlineHearing = formData.caseSubStage === "online_hearing";
  const isCaseSuspension = formData.caseSubStage === "case_suspension";
  // Regular Litigation stages: Response to lawsuit, Comment on lawsuit, Final hearing, Court hearing
  // These show: NEXT DATE, NOTE
  const isRegularLitigationStatus = ["response_to_lawsuit", "comment_on_lawsuit", "final_hearing", "court_hearing"].includes(formData.caseSubStage);
  // For non-litigation stages (registration, post_judgement) - fallback for other case statuses
  const isJudgmentStatusTemp = formData.caseSubStage === "judgment";
  const isRegularStage = formData.caseSubStage && !isTransferToCourt && !isOnlineHearing && !isCaseSuspension && !isRegularLitigationStatus && !isJudgmentStatusTemp;
  // Receipt of Judgment - shows Judgment Receipt Date field
  const isReceiptOfJudgment = formData.caseSubStage === "receipt_of_judgment";
  // Judgment option - shows Judgment Date, Favorable, Upload (Doc10 Page 3)
  const isJudgmentStatus = formData.caseSubStage === "judgment";

  // Supreme Court - auto Muscat (disabled) - includes supreme different panel and dispute variants
  const isSupremeCourt = isSupremeLevel;

  // Court Portal (Qadha) - show primary court dropdown
  const isCourtPortal = formData.fileStage === "court_portal";

  // Get Case Sub Stage options based on caseStage selection
  const getCaseSubStageOptions = () => {
    // Military Execution has its own Case Status options
    if (isMilitaryExecution) {
      return militaryExecutionStatusOptions;
    }
    // For Execution level, options depend on Case Stage (Doc13)
    if (formData.caseLevel === "execution") {
      switch (formData.caseStage) {
        case "registration":
          if (formData.fileStage === "court_portal") return courtPortalRegistrationOptions;
          if (formData.fileStage === "investment_trade") return registrationStageOptions.filter(opt => opt.value !== "schedule_hearing");
          return registrationStageOptions;
        case "litigation":
          return litigationStageOptions;
        case "post_judgement":
          return postJudgementStageOptions;
        case "active_execution":
          return executionStageOptions; // Only Active Execution uses executionStageOptions
        default:
          return [];
      }
    }
    switch (formData.caseStage) {
      case "litigation":
        // Add "Regular follow up" at the top for Before Court + Reconciliation + Litigation
        if (formData.fileStage === "before_court" && formData.caseLevel === "reconciliation") {
          return [
            { value: "regular_follow_up", label: "Regular follow up" },
            ...litigationStageOptions
          ];
        }
        return litigationStageOptions;
      case "registration":
        if (formData.fileStage === "court_portal") return courtPortalRegistrationOptions;
        if (formData.fileStage === "investment_trade") return registrationStageOptions.filter(opt => opt.value !== "schedule_hearing");
        return registrationStageOptions;
      case "post_judgement":
        return postJudgementStageOptions;
      default:
        return [];
    }
  };

  // Get wilayat options based on governorate
  const getWilayatOptions = () => {
    if (!formData.governorate) return [];
    return wilayatByGovernorate[formData.governorate] || [];
  };

  // Get counter color based on days remaining
  const getCounterColor = (days) => {
    if (days === null) return "bg-muted";
    if (days <= 0) return "bg-red-500 text-white";
    if (days <= 3) return "bg-orange-500 text-white";
    return "bg-muted";
  };

  // Calculate days since a date (for Case Stage counter)
  const getDaysSince = (dateString) => {
    if (!dateString) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const startDate = new Date(dateString);
    startDate.setHours(0, 0, 0, 0);
    const diffTime = today - startDate;
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  // Dynamic labels based on case level
  const getGovernorateLabel = () => {
    return "Governorate";
  };

  const getCourtLabel = () => {
    // For Execution + Dispute classification, label depends on disputeLevel
    if (formData.caseLevel === "execution" && formData.caseClassification === "dispute") {
      const disputeLabels = {
        primary: "Dispute Court - Primary",
        appeal: "Dispute Court - Appeal",
        supreme: "Dispute Court - Supreme",
      };
      return disputeLabels[formData.disputeLevel] || "Dispute Court";
    }
    const labels = {
      primary: "Primary Court",
      appeal: "Appeal Court",
      supreme: "Supreme Court",
      execution: "Execution Court",
      primary_different_panel: "Primary Court",
      appeal_different_panel: "Appeal Court",
      supreme_different_panel: "Supreme Court",
      primary_dispute: "Primary Court",
      appeal_dispute: "Appeal Court",
      supreme_dispute: "Supreme Court",
    };
    return labels[formData.caseLevel] || "Court";
  };

  const getCaseNoLabel = () => {
    const labels = {
      primary: "Primary No.",
      appeal: "Appeal No.",
      supreme: "Supreme No.",
      execution: "Execution No.",
      primary_different_panel: "Primary No.",
      appeal_different_panel: "Appeal No.",
      supreme_different_panel: "Supreme No.",
      primary_dispute: "Primary No.",
      appeal_dispute: "Appeal No.",
      supreme_dispute: "Supreme No.",
    };
    return labels[formData.caseLevel] || "Case No.";
  };

  // Get Dispute No label based on disputeLevel
  const getDisputeNoLabel = () => {
    const disputeLabels = {
      primary: "Dispute No. - Primary",
      appeal: "Dispute No. - Appeal",
      supreme: "Dispute No. - Supreme",
    };
    return disputeLabels[formData.disputeLevel] || "Dispute No.";
  };

  // Get Case Stage options - filter based on Case Level and Classification (Doc14)
  // "Close" option is always available in all conditions
  // "Active Execution" only shows when Case Level is Execution
  const getCaseStageOptions = () => {
    // For Execution level + Dispute classification, show Registration, Litigation, and Close
    if (formData.caseLevel === "execution" && formData.caseClassification === "dispute") {
      return caseStages.filter(opt => opt.value === "registration" || opt.value === "litigation" || opt.value === "close");
    }
    // For Execution level + Lawsuit/Orders/Grievance/etc., show Post Judgement, Active Execution, and Close
    if (formData.caseLevel === "execution" && formData.caseClassification && formData.caseClassification !== "dispute" && formData.caseClassification !== "temporary_file") {
      return caseStages.filter(opt => opt.value === "post_judgement" || opt.value === "active_execution" || opt.value === "close");
    }
    // For non-Execution levels, hide Active Execution option
    return caseStages.filter(opt => opt.value !== "active_execution");
  };

  // Get governorates based on file stage
  const getGovernorateOptions = () => {
    if (isCourtPortal) {
      return courtPortalGovernorates;
    }
    return governorates;
  };

  // Get Case Type options based on File Stage (for Edit tab)
  const getCaseTypeOptions = () => {
    switch (formData.fileStage) {
      case "investment_trade":
        return investmentTradeCaseTypes;
      case "court_portal":
        return courtPortalCaseTypes;
      case "military":
        return militaryCaseTypes;
      default:
        return courtPortalCaseTypes; // Default to Court Portal options
    }
  };

  // Get court options based on file stage and case level (or disputeLevel for Dispute Registration)
  const getCourtOptions = () => {
    if (!formData.governorate) return [];

    // For Dispute Registration, use disputeLevel instead of caseLevel
    const levelToUse = isDisputeRegistration ? formData.disputeLevel : formData.caseLevel;

    // Court Portal (Qadha) - multiple primary courts, single appeal court
    if (isCourtPortal) {
      if (levelToUse === "primary" || levelToUse === "execution" || levelToUse === "primary_different_panel" || levelToUse === "primary_dispute") {
        return courtPortalPrimaryCourts[formData.governorate] || [];
      }
      if (levelToUse === "appeal" || levelToUse === "appeal_different_panel" || levelToUse === "appeal_dispute") {
        const court = courtPortalAppealCourts[formData.governorate];
        return court ? [court] : [];
      }
      if (levelToUse === "supreme" || levelToUse === "supreme_different_panel" || levelToUse === "supreme_dispute") {
        return [supremeCourt];
      }
      return [];
    }

    // Military - always Muscat
    if (isMilitary) {
      return [{ value: "muscat", label: "Muscat" }];
    }

    // Investment and Trade (default) - single court per governorate
    if (levelToUse === "primary" || levelToUse === "primary_different_panel" || levelToUse === "primary_dispute") {
      const court = primaryCourts[formData.governorate];
      return court ? [court] : [];
    }
    if (levelToUse === "appeal" || levelToUse === "appeal_different_panel" || levelToUse === "appeal_dispute") {
      const court = appealCourts[formData.governorate];
      return court ? [court] : [];
    }
    if (levelToUse === "supreme" || levelToUse === "supreme_different_panel" || levelToUse === "supreme_dispute") {
      return [supremeCourt];
    }
    // For execution, use same as primary
    if (levelToUse === "execution") {
      const court = primaryCourts[formData.governorate];
      return court ? [court] : [];
    }
    return [];
  };

  // Check if court should be a dropdown (multiple options) or disabled input
  // For Dispute Registration, use disputeLevel; otherwise use caseLevel
  const levelForCourtDropdown = isDisputeRegistration ? formData.disputeLevel : formData.caseLevel;
  const isCourtDropdown = isCourtPortal && (levelForCourtDropdown === "primary" || levelForCourtDropdown === "execution" || levelForCourtDropdown === "primary_different_panel" || levelForCourtDropdown === "primary_dispute");

  // ── Reusable renderCaseForm ──────────────────────────────────────────────
  // Renders the full File Data form for any given form-data object.
  // Parameters:
  //   fd            – the form data state object
  //   changeFn      – handleChange equivalent (receives synthetic event {target:{name,value}})
  //   selectChangeFn– handleSelectChange equivalent (name, value)
  //   uploadFiles   – uploaded files array state
  //   setUploadFiles– setter for uploadFiles
  //   removeUpload  – function(fileId) to remove an uploaded file
  //   othersOpen    – showOthersConfirm state boolean
  //   setOthersOpen – setter for othersOpen
  //   idPrefix      – string prefix for file input IDs (e.g. "related-") to avoid DOM id collisions
  const renderCaseForm = (fd, changeFn, selectChangeFn, uploadFiles, setUploadFiles, removeUpload, othersOpen, setOthersOpen, idPrefix = "") => {
    // ── Computed conditions ──
    const _showCaseLevel = fd.fileStage !== "" && fd.fileStage !== "corporate";
    const _isBeforeCourt = fd.fileStage === "before_court";
    const _isMilitary = fd.fileStage === "military";
    const _isMilitaryExecution = _isMilitary && fd.caseLevel === "execution";
    const _isDifferentPanelOrDispute = fd.caseLevel === "primary_different_panel" || fd.caseLevel === "appeal_different_panel" || fd.caseLevel === "supreme_different_panel" || fd.caseLevel === "primary_dispute" || fd.caseLevel === "appeal_dispute" || fd.caseLevel === "supreme_dispute";
    const _isPrimaryLevel = fd.caseLevel === "primary" || fd.caseLevel === "primary_different_panel" || fd.caseLevel === "primary_dispute";
    const _isAppealLevel = fd.caseLevel === "appeal" || fd.caseLevel === "appeal_different_panel" || fd.caseLevel === "appeal_dispute";
    const _isSupremeLevel = fd.caseLevel === "supreme" || fd.caseLevel === "supreme_different_panel" || fd.caseLevel === "supreme_dispute";
    const _showCaseClassification = _showCaseLevel && fd.caseLevel && fd.caseType && !_isMilitaryExecution;
    const _showCaseStage = _showCaseClassification && fd.caseClassification;
    const _isRegistrationStage = fd.caseStage === "registration";
    const _isDisputeRegistration = _isRegistrationStage && (_isPrimaryLevel || _isAppealLevel || _isSupremeLevel) && fd.caseClassification === "dispute";
    const _isCloseStage = fd.caseStage === "close";
    const _showGovernorateFields = _isMilitaryExecution
      ? (_showCaseLevel && fd.caseLevel && !_isCloseStage)
      : _isDisputeRegistration
        ? (_showCaseStage && fd.caseStage && !_isCloseStage)
        : (_showCaseStage && fd.caseStage && !_isRegistrationStage && !_isCloseStage);
    const _showDisputeRegistrationCaseStatus = _isDisputeRegistration && fd.governorate && fd.disputeLevel && fd.court;
    const _showCaseSubStage = _isBeforeCourt
      ? (fd.caseLevel && fd.caseStage && !_isCloseStage)
      : _isDisputeRegistration
        ? _showDisputeRegistrationCaseStatus
        : _isRegistrationStage
          ? (_showCaseStage && !_isCloseStage)
          : (_isMilitaryExecution ? (_showGovernorateFields && fd.governorate && !_isCloseStage) : (_showGovernorateFields && fd.governorate && !_isCloseStage));
    const _isCorporate = fd.fileStage === "corporate";
    const _isTransferToCourt = fd.caseSubStage === "transfer_to_court";
    const _isOnlineHearing = fd.caseSubStage === "online_hearing";
    const _isCaseSuspension = fd.caseSubStage === "case_suspension";
    const _isRegularLitigationStatus = ["response_to_lawsuit", "comment_on_lawsuit", "final_hearing", "court_hearing"].includes(fd.caseSubStage);
    const _isJudgmentStatusTemp = fd.caseSubStage === "judgment";
    const _isRegularStage = fd.caseSubStage && !_isTransferToCourt && !_isOnlineHearing && !_isCaseSuspension && !_isRegularLitigationStatus && !_isJudgmentStatusTemp;
    const _isReceiptOfJudgment = fd.caseSubStage === "receipt_of_judgment";
    const _isJudgmentStatus = fd.caseSubStage === "judgment";
    const _isSupremeCourt = _isSupremeLevel;
    const _isCourtPortal = fd.fileStage === "court_portal";

    // ── Helper functions (parameterised by fd) ──
    const _getCaseSubStageOptions = () => {
      if (_isMilitaryExecution) return militaryExecutionStatusOptions;
      if (fd.caseLevel === "execution") {
        switch (fd.caseStage) {
          case "registration":
            if (fd.fileStage === "court_portal") return courtPortalRegistrationOptions;
            if (fd.fileStage === "investment_trade") return registrationStageOptions.filter(opt => opt.value !== "schedule_hearing");
            return registrationStageOptions;
          case "litigation": return litigationStageOptions;
          case "post_judgement": return postJudgementStageOptions;
          case "active_execution": return executionStageOptions;
          default: return [];
        }
      }
      switch (fd.caseStage) {
        case "litigation":
          if (fd.fileStage === "before_court" && fd.caseLevel === "reconciliation") {
            return [{ value: "regular_follow_up", label: "Regular follow up" }, ...litigationStageOptions];
          }
          return litigationStageOptions;
        case "registration":
          if (fd.fileStage === "court_portal") return courtPortalRegistrationOptions;
          if (fd.fileStage === "investment_trade") return registrationStageOptions.filter(opt => opt.value !== "schedule_hearing");
          return registrationStageOptions;
        case "post_judgement": return postJudgementStageOptions;
        default: return [];
      }
    };

    const _getWilayatOptions = () => {
      if (!fd.governorate) return [];
      return wilayatByGovernorate[fd.governorate] || [];
    };

    const _getGovernorateLabel = () => "Governorate";

    const _getCourtLabel = () => {
      if (fd.caseLevel === "execution" && fd.caseClassification === "dispute") {
        const disputeLabels = { primary: "Dispute Court - Primary", appeal: "Dispute Court - Appeal", supreme: "Dispute Court - Supreme" };
        return disputeLabels[fd.disputeLevel] || "Dispute Court";
      }
      const labels = {
        primary: "Primary Court", appeal: "Appeal Court", supreme: "Supreme Court", execution: "Execution Court",
        primary_different_panel: "Primary Court", appeal_different_panel: "Appeal Court", supreme_different_panel: "Supreme Court",
        primary_dispute: "Primary Court", appeal_dispute: "Appeal Court", supreme_dispute: "Supreme Court",
      };
      return labels[fd.caseLevel] || "Court";
    };

    const _getCaseNoLabel = () => {
      const labels = {
        primary: "Primary No.", appeal: "Appeal No.", supreme: "Supreme No.", execution: "Execution No.",
        primary_different_panel: "Primary No.", appeal_different_panel: "Appeal No.", supreme_different_panel: "Supreme No.",
        primary_dispute: "Primary No.", appeal_dispute: "Appeal No.", supreme_dispute: "Supreme No.",
      };
      return labels[fd.caseLevel] || "Case No.";
    };

    const _getDisputeNoLabel = () => {
      const disputeLabels = { primary: "Dispute No. - Primary", appeal: "Dispute No. - Appeal", supreme: "Dispute No. - Supreme" };
      return disputeLabels[fd.disputeLevel] || "Dispute No.";
    };

    const _getCaseStageOptions = () => {
      if (fd.caseLevel === "execution" && fd.caseClassification === "dispute") {
        return caseStages.filter(opt => opt.value === "registration" || opt.value === "litigation" || opt.value === "close");
      }
      if (fd.caseLevel === "execution" && fd.caseClassification && fd.caseClassification !== "dispute" && fd.caseClassification !== "temporary_file") {
        return caseStages.filter(opt => opt.value === "post_judgement" || opt.value === "active_execution" || opt.value === "close");
      }
      return caseStages.filter(opt => opt.value !== "active_execution");
    };

    const _getGovernorateOptions = () => {
      if (_isCourtPortal) return courtPortalGovernorates;
      return governorates;
    };

    const _getCaseTypeOptions = () => {
      switch (fd.fileStage) {
        case "investment_trade": return investmentTradeCaseTypes;
        case "court_portal": return courtPortalCaseTypes;
        case "military": return militaryCaseTypes;
        default: return courtPortalCaseTypes;
      }
    };

    const _getCourtOptions = () => {
      if (!fd.governorate) return [];
      const levelToUse = _isDisputeRegistration ? fd.disputeLevel : fd.caseLevel;
      if (_isCourtPortal) {
        if (levelToUse === "primary" || levelToUse === "execution" || levelToUse === "primary_different_panel" || levelToUse === "primary_dispute") {
          return courtPortalPrimaryCourts[fd.governorate] || [];
        }
        if (levelToUse === "appeal" || levelToUse === "appeal_different_panel" || levelToUse === "appeal_dispute") {
          const court = courtPortalAppealCourts[fd.governorate];
          return court ? [court] : [];
        }
        if (levelToUse === "supreme" || levelToUse === "supreme_different_panel" || levelToUse === "supreme_dispute") {
          return [supremeCourt];
        }
        return [];
      }
      if (_isMilitary) return [{ value: "muscat", label: "Muscat" }];
      if (levelToUse === "primary" || levelToUse === "primary_different_panel" || levelToUse === "primary_dispute") {
        const court = primaryCourts[fd.governorate];
        return court ? [court] : [];
      }
      if (levelToUse === "appeal" || levelToUse === "appeal_different_panel" || levelToUse === "appeal_dispute") {
        const court = appealCourts[fd.governorate];
        return court ? [court] : [];
      }
      if (levelToUse === "supreme" || levelToUse === "supreme_different_panel" || levelToUse === "supreme_dispute") {
        return [supremeCourt];
      }
      if (levelToUse === "execution") {
        const court = primaryCourts[fd.governorate];
        return court ? [court] : [];
      }
      return [];
    };

    const _levelForCourtDropdown = _isDisputeRegistration ? fd.disputeLevel : fd.caseLevel;
    const _isCourtDropdown = _isCourtPortal && (_levelForCourtDropdown === "primary" || _levelForCourtDropdown === "execution" || _levelForCourtDropdown === "primary_different_panel" || _levelForCourtDropdown === "primary_dispute");

    // ── Upload helper ──
    const handleFileUpload = (inputId) => {
      const el = document.getElementById(inputId);
      if (el) el.click();
    };
    const onFileSelected = (e) => {
      if (e.target.files && e.target.files[0]) {
        const file = e.target.files[0];
        setUploadFiles(prev => [...prev, { id: Date.now(), name: file.name, size: file.size, file }]);
        e.target.value = '';
      }
    };

    // ── JSX ──
    return (
      <>
        {/* MAIN GRID */}
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {/* File Stage */}
          <div className="space-y-2">
            <Label>File Stage</Label>
            <Select value={fd.fileStage} onValueChange={(value) => selectChangeFn("fileStage", value)}>
              <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
              <SelectContent>
                {fileStages.map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
              </SelectContent>
            </Select>
          </div>

          {/* Corporate Type */}
          {_isCorporate && (
            <div className="space-y-2">
              <Label>Corporate Type</Label>
              <Select value={fd.corporateType} onValueChange={(value) => selectChangeFn("corporateType", value)}>
                <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                <SelectContent>
                  {corporateTypeOptions.map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Corporate remaining fields */}
          {_isCorporate && fd.corporateType && (
            <>
              <div className="space-y-2">
                <Label>Follow Date</Label>
                <div className="flex gap-2">
                  <Input name="followDate" type="date" value={fd.followDate} onChange={changeFn} className="h-10 flex-1" />
                  <div className={`h-10 w-10 flex items-center justify-center border rounded-md text-sm font-medium ${getCounterColor(getDaysRemaining(fd.followDate))}`}>
                    {getDaysRemaining(fd.followDate) !== null ? getDaysRemaining(fd.followDate) : "-"}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Note</Label>
                <Input name="notes" value={fd.notes} onChange={changeFn} placeholder="Enter notes..." className="h-10" />
              </div>
            </>
          )}

          {/* Case Level with Counter - for Before Court */}
          {_showCaseLevel && _isBeforeCourt && (
            <div className="space-y-2">
              <Label>Case Level</Label>
              <div className="flex gap-2">
                <Select value={fd.caseLevel} onValueChange={(value) => selectChangeFn("caseLevel", value)}>
                  <SelectTrigger className="h-10 flex-1"><SelectValue placeholder="Please Select" /></SelectTrigger>
                  <SelectContent>
                    {beforeLitigationStageOptions.map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                  </SelectContent>
                </Select>
                <div className="h-10 w-10 flex items-center justify-center border rounded-md bg-muted text-sm font-medium">
                  {fd.caseLevel ? (getDaysSince(fd.caseLevelChangedDate) || 0) + 1 : "-"}
                </div>
              </div>
            </div>
          )}

          {/* Case Stage - for Before Court */}
          {_isBeforeCourt && fd.caseLevel && (
            <div className="space-y-2">
              <Label>Case Stage</Label>
              <div className="flex gap-2">
                <Select value={fd.caseStage} onValueChange={(value) => selectChangeFn("caseStage", value)}>
                  <SelectTrigger className="h-10 flex-1"><SelectValue placeholder="Please Select" /></SelectTrigger>
                  <SelectContent>
                    {caseStages.filter(opt => opt.value !== "active_execution" && opt.value !== "post_judgement").map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="h-10 w-10 flex items-center justify-center border rounded-md bg-muted text-sm font-medium">
                  {fd.caseStage ? (getDaysSince(fd.caseStageChangedDate) || 0) + 1 : "-"}
                </div>
              </div>
            </div>
          )}

          {/* Before Court - remaining fields after Case Stage */}
          {_isBeforeCourt && fd.caseLevel && fd.caseStage && fd.caseStage !== "registration" && fd.caseStage !== "close" && (
            <>
              <div className="space-y-2">
                <Label>Governorate</Label>
                <Select value={fd.governorate} onValueChange={(value) => selectChangeFn("governorate", value)}>
                  <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                  <SelectContent>
                    {governorates.map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Location</Label>
                <Select value={fd.wilayat} onValueChange={(value) => selectChangeFn("wilayat", value)}>
                  <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                  <SelectContent>
                    {_getWilayatOptions().map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{beforeLitigationStageOptions.find(opt => opt.value === fd.beforeLitigationStatus)?.label || ""} No.</Label>
                <Input name="beforeLitigationNo" value={fd.beforeLitigationNo} onChange={changeFn} placeholder="Enter number" className="h-10" />
              </div>
              <div className="space-y-2">
                <Label>Case Status</Label>
                <div className="flex gap-2">
                  <Select value={fd.beforeLitigationCaseStatus} onValueChange={(value) => selectChangeFn("beforeLitigationCaseStatus", value)}>
                    <SelectTrigger className="h-10 flex-1"><SelectValue placeholder="Please Select" /></SelectTrigger>
                    <SelectContent>
                      {fd.caseLevel === "reconciliation" && fd.caseStage === "litigation" && (
                        <SelectItem value="regular_follow_up">Regular follow up</SelectItem>
                      )}
                      {beforeCourtCaseStatusOptions.map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                    </SelectContent>
                  </Select>
                  <div className="h-10 w-10 flex items-center justify-center border rounded-md bg-muted text-sm font-medium">
                    {fd.statusCount || 0}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Case Level with Counter - for non-Before Court stages */}
          {_showCaseLevel && !_isBeforeCourt && (
            <div className="space-y-2">
              <Label>Case Level</Label>
              <div className="flex gap-2">
                <Select value={fd.caseLevel} onValueChange={(value) => selectChangeFn("caseLevel", value)}>
                  <SelectTrigger className="h-10 flex-1"><SelectValue placeholder="Please Select" /></SelectTrigger>
                  <SelectContent>
                    {caseLevels
                      .filter((opt) => {
                        if (fd.fileStage === "military") return ["primary", "appeal", "supreme"].includes(opt.value);
                        return true;
                      })
                      .map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                  </SelectContent>
                </Select>
                <div className="h-10 w-10 flex items-center justify-center border rounded-md bg-muted text-sm font-medium">
                  {fd.caseLevel ? (getDaysSince(fd.caseLevelChangedDate) || 0) + 1 : "-"}
                </div>
              </div>
            </div>
          )}

          {/* Case Type */}
          {_showCaseLevel && !_isBeforeCourt && fd.caseLevel && (
            <div className="space-y-2">
              <Label>Case Type</Label>
              <Select value={fd.caseType} onValueChange={(value) => selectChangeFn("caseType", value)}>
                <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                <SelectContent>
                  {_getCaseTypeOptions().map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Case Classification */}
          {_showCaseClassification && (
            <div className="space-y-2">
              <Label>Case Classification</Label>
              <Select value={fd.caseClassification} onValueChange={(value) => selectChangeFn("caseClassification", value)} disabled={_isMilitary}>
                <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                <SelectContent>
                  {caseClassifications
                    .filter((opt) => {
                      if ((_isPrimaryLevel || _isAppealLevel || _isSupremeLevel) && opt.value === "dispute") return false;
                      return true;
                    })
                    .map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Case Stage */}
          {_showCaseStage && (
            <div className="space-y-2">
              <Label>Case Stage</Label>
              <div className="flex gap-2">
                <Select value={fd.caseStage} onValueChange={(value) => selectChangeFn("caseStage", value)}>
                  <SelectTrigger className="h-10 flex-1"><SelectValue placeholder="Please Select" /></SelectTrigger>
                  <SelectContent>
                    {_getCaseStageOptions().map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                  </SelectContent>
                </Select>
                <div className="h-10 w-10 flex items-center justify-center border rounded-md bg-muted text-sm font-medium">
                  {fd.caseStage ? (getDaysSince(fd.caseStageChangedDate) || 0) + 1 : "-"}
                </div>
              </div>
            </div>
          )}

          {/* Close Stage fields */}
          {_isCloseStage && (
            <>
              <div className="space-y-2">
                <Label>Case Status</Label>
                <div className="flex gap-2">
                  <Select
                    value={fd.closeReason}
                    onValueChange={(value) => {
                      if (value === "others") {
                        setOthersOpen(true);
                      } else {
                        selectChangeFn("closeReason", value);
                      }
                    }}
                  >
                    <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                    <SelectContent>
                      {closeReasonOptions.map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                    </SelectContent>
                  </Select>
                  <div className={`h-10 w-10 flex items-center justify-center border rounded-md text-sm font-medium ${getCounterColor(getDaysRemaining(fd.caseStageChangedDate))}`}>
                    {getDaysRemaining(fd.caseStageChangedDate) !== null ? getDaysRemaining(fd.caseStageChangedDate) : "-"}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Task</Label>
                <Select value={fd.generalTask} onValueChange={(value) => selectChangeFn("generalTask", value)}>
                  <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                  <SelectContent></SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Note</Label>
                <Input name="notes" value={fd.notes} onChange={changeFn} placeholder="Enter notes..." className="h-10" />
              </div>
              <div className="space-y-2">
                <Label>Follow Date</Label>
                <div className="flex gap-2">
                  <Input name="followDate" type="date" value={fd.followDate} onChange={changeFn} className="h-10 flex-1" />
                  <div className={`h-10 w-10 flex items-center justify-center border rounded-md text-sm font-medium ${getCounterColor(getDaysRemaining(fd.followDate))}`}>
                    {getDaysRemaining(fd.followDate) !== null ? getDaysRemaining(fd.followDate) : "-"}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Upload</Label>
                <div className="flex items-center gap-2">
                  <input type="file" id={`${idPrefix}closeStageFileUpload`} className="hidden" onChange={onFileSelected} />
                  <Button type="button" variant="outline" className="h-10 gap-2" onClick={() => handleFileUpload(`${idPrefix}closeStageFileUpload`)}>
                    <Upload className="h-4 w-4" /> Upload File
                  </Button>
                  <Button type="button" variant="outline" size="icon" className="h-10 w-10" onClick={() => handleFileUpload(`${idPrefix}closeStageFileUpload`)}>
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}

          {/* Dispute Level - Execution + Dispute + Litigation */}
          {fd.caseLevel === "execution" && fd.caseClassification === "dispute" && fd.caseStage === "litigation" && (
            <div className="space-y-2">
              <Label>Dispute Level</Label>
              <Select value={fd.disputeLevel} onValueChange={(value) => selectChangeFn("disputeLevel", value)}>
                <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                <SelectContent>
                  {disputeLevelOptions.map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* DISPUTE REGISTRATION FLOW: Governorate */}
          {_showGovernorateFields && _isDisputeRegistration && (
            <div className="space-y-2">
              <Label>Governorate</Label>
              <Select value={fd.governorate} onValueChange={(value) => selectChangeFn("governorate", value)}>
                <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                <SelectContent>
                  {_getGovernorateOptions().map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Court Level - Dispute Registration */}
          {_showGovernorateFields && _isDisputeRegistration && fd.governorate && (
            <div className="space-y-2">
              <Label>Court Level</Label>
              <Select value={fd.disputeLevel} onValueChange={(value) => selectChangeFn("disputeLevel", value)}>
                <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                <SelectContent>
                  {disputeLevelOptions.map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Court Location - Dispute Registration */}
          {_showGovernorateFields && _isDisputeRegistration && fd.governorate && fd.disputeLevel && (
            <div className="space-y-2">
              <Label>Court Location</Label>
              {fd.disputeLevel === "supreme" ? (
                <Input value="Muscat" disabled={true} className="h-10 bg-muted" readOnly />
              ) : _isCourtDropdown ? (
                <Select value={fd.court} onValueChange={(value) => selectChangeFn("court", value)}>
                  <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                  <SelectContent>
                    {_getCourtOptions().map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                  </SelectContent>
                </Select>
              ) : (
                <Input value={_getCourtOptions()[0]?.label || ""} disabled={true} className="h-10 bg-muted" readOnly />
              )}
            </div>
          )}

          {/* Dispute Number - Dispute Registration */}
          {_showGovernorateFields && _isDisputeRegistration && fd.governorate && fd.disputeLevel && fd.court && (
            <div className="space-y-2">
              <Label>Dispute Number</Label>
              <Input name="disputeNo" value={fd.disputeNo} onChange={changeFn} placeholder="Enter dispute number" className="h-10" />
            </div>
          )}

          {/* NORMAL FLOW: Governorate */}
          {_showGovernorateFields && !_isDisputeRegistration && (
            <div className="space-y-2">
              <Label>{_getGovernorateLabel()}</Label>
              <Select
                value={fd.governorate}
                onValueChange={(value) => selectChangeFn("governorate", value)}
                disabled={_isSupremeCourt || _isMilitary || fd.disputeLevel === "supreme"}
              >
                <SelectTrigger className={cn("h-10", (_isSupremeCourt || _isMilitary || fd.disputeLevel === "supreme") && "bg-muted")}>
                  <SelectValue placeholder="Please Select" />
                </SelectTrigger>
                <SelectContent>
                  {_getGovernorateOptions().map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Court - non-Dispute Registration */}
          {_showGovernorateFields && !_isDisputeRegistration && !(_isDifferentPanelOrDispute && fd.caseStage === "litigation") && (fd.caseStage !== "litigation" || fd.governorate) && (
            <div className="space-y-2">
              <Label>{_getCourtLabel()}</Label>
              {fd.disputeLevel === "supreme" ? (
                <Input value="Muscat" disabled={true} className="h-10 bg-muted" readOnly />
              ) : _isCourtDropdown ? (
                <Select value={fd.court} onValueChange={(value) => selectChangeFn("court", value)}>
                  <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                  <SelectContent>
                    {_getCourtOptions().map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                  </SelectContent>
                </Select>
              ) : (
                <Input value={_getCourtOptions()[0]?.label || ""} disabled={true} className="h-10 bg-muted" readOnly />
              )}
            </div>
          )}

          {/* Case No. - non-Dispute Registration */}
          {_showGovernorateFields && !_isDisputeRegistration && !(_isDifferentPanelOrDispute && fd.caseStage === "litigation") && (fd.caseStage !== "litigation" || fd.governorate) && (
            <div className="space-y-2">
              <Label>{_getCaseNoLabel()}</Label>
              <Input name="caseNo" value={fd.caseNo} onChange={changeFn} placeholder="Enter case number" className="h-10" />
            </div>
          )}

          {/* Dispute No. - execution + dispute */}
          {_showGovernorateFields && fd.caseLevel === "execution" && fd.caseClassification === "dispute" && fd.disputeLevel && (
            <div className="space-y-2">
              <Label>{_getDisputeNoLabel()}</Label>
              <Input name="disputeNo" value={fd.disputeNo} onChange={changeFn} placeholder="Enter dispute number" className="h-10" />
            </div>
          )}

          {/* Different Panel Fields */}
          {(fd.caseLevel === "primary_different_panel" || fd.caseLevel === "appeal_different_panel" || fd.caseLevel === "supreme_different_panel") && fd.caseStage === "litigation" && (
            <>
              <div className="space-y-2">
                <Label>
                  {fd.caseLevel === "primary_different_panel" ? "Primary" : fd.caseLevel === "appeal_different_panel" ? "Appeal" : "Supreme"} (Different Panel) Court
                </Label>
                {_isCourtDropdown ? (
                  <Select value={fd.differentPanelCode} onValueChange={(value) => selectChangeFn("differentPanelCode", value)}>
                    <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                    <SelectContent>
                      {_getCourtOptions().map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input name="differentPanelCode" value={_getCourtOptions()[0]?.label || ""} disabled className="h-10 bg-muted" />
                )}
              </div>
              <div className="space-y-2">
                <Label>
                  {fd.caseLevel === "primary_different_panel" ? "Primary" : fd.caseLevel === "appeal_different_panel" ? "Appeal" : "Supreme"} (Different Panel) No.
                </Label>
                <Input name="differentPanelNo" value={fd.differentPanelNo} onChange={changeFn} placeholder="Enter number" className="h-10" />
              </div>
            </>
          )}

          {/* Dispute Level Fields */}
          {(fd.caseLevel === "primary_dispute" || fd.caseLevel === "appeal_dispute" || fd.caseLevel === "supreme_dispute") && fd.caseStage === "litigation" && (
            <>
              <div className="space-y-2">
                <Label>
                  {fd.caseLevel === "primary_dispute" ? "Primary" : fd.caseLevel === "appeal_dispute" ? "Appeal" : "Supreme"} (Dispute) Court
                </Label>
                {_isCourtDropdown ? (
                  <Select value={fd.disputeLevelCode} onValueChange={(value) => selectChangeFn("disputeLevelCode", value)}>
                    <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                    <SelectContent>
                      {_getCourtOptions().map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input name="disputeLevelCode" value={_getCourtOptions()[0]?.label || ""} disabled className="h-10 bg-muted" />
                )}
              </div>
              <div className="space-y-2">
                <Label>
                  {fd.caseLevel === "primary_dispute" ? "Primary" : fd.caseLevel === "appeal_dispute" ? "Appeal" : "Supreme"} (Dispute) No.
                </Label>
                <Input name="disputeLevelNo" value={fd.disputeLevelNo} onChange={changeFn} placeholder="Enter number" className="h-10" />
              </div>
            </>
          )}

          {/* Wilayat - Before court */}
          {_showCaseSubStage && fd.fileStage === "before_court" && fd.governorate && !_isRegistrationStage && fd.caseStage !== "litigation" && (
            <div className="space-y-2">
              <Label>Wilayat</Label>
              <Select value={fd.wilayat} onValueChange={(value) => selectChangeFn("wilayat", value)}>
                <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                <SelectContent>
                  {_getWilayatOptions().map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Case Status - non-registration, non-Before Court */}
          {_showCaseSubStage && !_isRegistrationStage && !_isBeforeCourt && (
            <div className="space-y-2">
              <Label>Case Status</Label>
              <div className="flex gap-2">
                <Select value={fd.caseSubStage} onValueChange={(value) => selectChangeFn("caseSubStage", value)}>
                  <SelectTrigger className="h-10 flex-1"><SelectValue placeholder="Please Select" /></SelectTrigger>
                  <SelectContent>
                    {_getCaseSubStageOptions().map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                  </SelectContent>
                </Select>
                <div className="h-10 w-10 flex items-center justify-center border rounded-md bg-muted text-sm font-medium">
                  {fd.caseSubStage ? (getDaysSince(fd.caseStatusChangedDate) || 0) + 1 : "-"}
                </div>
              </div>
            </div>
          )}

          {/* Court Panel */}
          {fd.caseStage === "litigation" && fd.caseSubStage && (fd.caseLevel === "primary" || fd.caseLevel === "primary_different_panel" || fd.caseLevel === "primary_dispute") && (
            <div className="space-y-2">
              <Label>Court Panel</Label>
              <Select value={fd.courtPanel} onValueChange={(value) => selectChangeFn("courtPanel", value)}>
                <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                <SelectContent>
                  {courtPanelOptions.map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Transfer to Court fields */}
          {_isTransferToCourt && (
            <>
              <div className="space-y-2">
                <Label>Task</Label>
                <Input value="Court System" disabled className="h-10 bg-muted" />
              </div>
              <div className="space-y-2">
                <Label>Note</Label>
                <Input name="notes" value={fd.notes} onChange={changeFn} placeholder="Enter notes..." className="h-10 overflow-x-scroll" />
              </div>
              <div className="space-y-2">
                <Label>Upload</Label>
                <div className="flex items-center gap-2">
                  <input type="file" id={`${idPrefix}transferFileUpload`} className="hidden" onChange={onFileSelected} />
                  <Button type="button" variant="outline" className="h-10 gap-2" onClick={() => handleFileUpload(`${idPrefix}transferFileUpload`)}>
                    <Upload className="h-4 w-4" /> Upload File
                  </Button>
                  <Button type="button" variant="outline" size="icon" className="h-10 w-10" onClick={() => handleFileUpload(`${idPrefix}transferFileUpload`)}>
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}

          {/* Regular Litigation Status fields */}
          {_isRegularLitigationStatus && (
            <>
              <div className="space-y-2">
                <Label>Task</Label>
                {fd.caseSubStage === "response_to_lawsuit" ? (
                  <Input value="Response Memo" disabled className="h-10 bg-muted" />
                ) : fd.caseSubStage === "comment_on_lawsuit" ? (
                  <Input value="Response Memo" disabled className="h-10 bg-muted" />
                ) : fd.caseSubStage === "final_hearing" ? (
                  <Input value="Court System" disabled className="h-10 bg-muted" />
                ) : (
                  <Select value={fd.generalTask} onValueChange={(value) => selectChangeFn("generalTask", value)}>
                    <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All</SelectItem>
                      <SelectItem value="registration">Registration Tracking</SelectItem>
                      <SelectItem value="response_memo">Response Memo</SelectItem>
                      <SelectItem value="court_secretariat">Court Secretariat</SelectItem>
                      <SelectItem value="court_system">Court System</SelectItem>
                      <SelectItem value="expert_follow_up">Expert Follow-up</SelectItem>
                      <SelectItem value="enforcement_dep">Enforcement Dep.</SelectItem>
                      <SelectItem value="transfer_of_fees">Transfer of Fees</SelectItem>
                      <SelectItem value="client_response">Client Response</SelectItem>
                      <SelectItem value="meeting">Meeting</SelectItem>
                      <SelectItem value="invoice_issuance">Invoice Issuance</SelectItem>
                      <SelectItem value="file_closure">File Closure</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>
              <div className="space-y-2">
                <Label>Note</Label>
                <Input name="notes" value={fd.notes} onChange={changeFn} placeholder="Enter notes..." className="h-10 overflow-x-scroll" />
              </div>
              {["court_hearing", "final_hearing"].includes(fd.caseSubStage) && (
                <>
                  <div className="space-y-2">
                    <Label>Session Date</Label>
                    <Input name="nextSessionDate" type="date" value={fd.nextSessionDate} onChange={changeFn} className="h-10" />
                  </div>
                  <div className="space-y-2">
                    <Label>Session Time</Label>
                    <TimePicker
                      value={fd.sessionRollTime}
                      onChange={(value) => changeFn({ target: { name: "sessionRollTime", value } })}
                      minHour={8} maxHour={18} placeholder="Select time"
                    />
                  </div>
                </>
              )}
              <div className="space-y-2">
                <Label>Follow Date</Label>
                <div className="flex gap-2">
                  <Input name="followDate" type="date" value={fd.followDate} onChange={changeFn} className="h-10 flex-1" />
                  <div className={`h-10 w-10 flex items-center justify-center border rounded-md text-sm font-medium ${getCounterColor(getDaysRemaining(fd.followDate))}`}>
                    {getDaysRemaining(fd.followDate) !== null ? getDaysRemaining(fd.followDate) : "-"}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Upload</Label>
                <div className="flex items-center gap-2">
                  <input type="file" id={`${idPrefix}litigationFileUpload`} className="hidden" onChange={onFileSelected} />
                  <Button type="button" variant="outline" className="h-10 gap-2" onClick={() => handleFileUpload(`${idPrefix}litigationFileUpload`)}>
                    <Upload className="h-4 w-4" /> Upload File
                  </Button>
                  <Button type="button" variant="outline" size="icon" className="h-10 w-10" onClick={() => handleFileUpload(`${idPrefix}litigationFileUpload`)}>
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}

          {/* Online Hearing fields */}
          {_isOnlineHearing && (
            <>
              <div className="space-y-2">
                <Label>Task</Label>
                <Select value={fd.generalTask} onValueChange={(value) => selectChangeFn("generalTask", value)}>
                  <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    <SelectItem value="registration">Registration Tracking</SelectItem>
                    <SelectItem value="response_memo">Response Memo</SelectItem>
                    <SelectItem value="court_secretariat">Court Secretariat</SelectItem>
                    <SelectItem value="court_system">Court System</SelectItem>
                    <SelectItem value="expert_follow_up">Expert Follow-up</SelectItem>
                    <SelectItem value="enforcement_dep">Enforcement Dep.</SelectItem>
                    <SelectItem value="transfer_of_fees">Transfer of Fees</SelectItem>
                    <SelectItem value="client_response">Client Response</SelectItem>
                    <SelectItem value="meeting">Meeting</SelectItem>
                    <SelectItem value="invoice_issuance">Invoice Issuance</SelectItem>
                    <SelectItem value="file_closure">File Closure</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Session Date</Label>
                <div className="flex gap-2">
                  <Input name="nextSessionDate" type="date" value={fd.nextSessionDate} onChange={changeFn} className="h-10 flex-1" />
                  <div className={`h-10 w-10 flex items-center justify-center border rounded-md text-sm font-medium ${getCounterColor(getDaysRemaining(fd.nextSessionDate))}`}>
                    {getDaysRemaining(fd.nextSessionDate) !== null ? getDaysRemaining(fd.nextSessionDate) : "-"}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Session Roll Time</Label>
                <TimePicker
                  value={fd.sessionRollTime}
                  onChange={(value) => changeFn({ target: { name: "sessionRollTime", value } })}
                  minHour={8} maxHour={18} placeholder="Select time"
                />
              </div>
              <div className="space-y-2">
                <Label>Note</Label>
                <Input name="notes" value={fd.notes} onChange={changeFn} placeholder="Enter notes..." className="h-10 overflow-x-scroll" />
              </div>
              <div className="space-y-2">
                <Label>Upload</Label>
                <div className="flex items-center gap-2">
                  <input type="file" id={`${idPrefix}onlineHearingFileUpload`} className="hidden" onChange={onFileSelected} />
                  <Button type="button" variant="outline" className="h-10 gap-2" onClick={() => handleFileUpload(`${idPrefix}onlineHearingFileUpload`)}>
                    <Upload className="h-4 w-4" /> Upload File
                  </Button>
                  <Button type="button" variant="outline" size="icon" className="h-10 w-10" onClick={() => handleFileUpload(`${idPrefix}onlineHearingFileUpload`)}>
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}

          {/* Case Suspension fields */}
          {_isCaseSuspension && (
            <>
              <div className="space-y-2">
                <Label>Reason</Label>
                <Select value={fd.reason} onValueChange={(value) => selectChangeFn("reason", value)}>
                  <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                  <SelectContent>
                    {suspensionReasons.map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Task</Label>
                <Input value="Court System" disabled className="h-10 bg-muted" />
              </div>
              <div className="space-y-2">
                <Label>Follow Date</Label>
                <div className="flex gap-2">
                  <Input name="followDate" type="date" value={fd.followDate} onChange={changeFn} className="h-10 flex-1" />
                  <div className={`h-10 w-10 flex items-center justify-center border rounded-md text-sm font-medium ${getCounterColor(getDaysRemaining(fd.followDate))}`}>
                    {getDaysRemaining(fd.followDate) !== null ? getDaysRemaining(fd.followDate) : "-"}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Note</Label>
                <Input name="notes" value={fd.notes} onChange={changeFn} placeholder="Enter notes..." className="h-10 overflow-x-scroll" />
              </div>
              <div className="space-y-2">
                <Label>Upload</Label>
                <div className="flex items-center gap-2">
                  <input type="file" id={`${idPrefix}suspensionFileUpload`} className="hidden" onChange={onFileSelected} />
                  <Button type="button" variant="outline" className="h-10 gap-2" onClick={() => handleFileUpload(`${idPrefix}suspensionFileUpload`)}>
                    <Upload className="h-4 w-4" /> Upload File
                  </Button>
                  <Button type="button" variant="outline" size="icon" className="h-10 w-10" onClick={() => handleFileUpload(`${idPrefix}suspensionFileUpload`)}>
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}

          {/* Judgment Status fields */}
          {_isJudgmentStatus && (
            <>
              <div className="space-y-2">
                <Label>Judgment Date</Label>
                <div className="flex gap-2">
                  <Input name="judgmentDate" type="date" value={fd.judgmentDate} onChange={changeFn} className="h-10 flex-1" />
                  <div className="h-10 w-10 flex items-center justify-center border rounded-md bg-muted text-sm font-medium">
                    {getDaysRemaining(fd.judgmentDate) ?? '-'}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Favorable</Label>
                <Select value={fd.favorable} onValueChange={(value) => selectChangeFn("favorable", value)}>
                  <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                  <SelectContent>
                    {favorableOptions.map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Task</Label>
                <Input value="Court System" disabled className="h-10 bg-muted" />
              </div>
              <div className="space-y-2">
                <Label>Note</Label>
                <Input name="notes" value={fd.notes} onChange={changeFn} placeholder="Enter notes..." className="h-10" />
              </div>
              <div className="space-y-2">
                <Label>Follow Date</Label>
                <div className="flex gap-2">
                  <Input name="followDate" type="date" value={fd.followDate} onChange={changeFn} className="h-10 flex-1" />
                  <div className={`h-10 w-10 flex items-center justify-center border rounded-md text-sm font-medium ${getCounterColor(getDaysRemaining(fd.followDate))}`}>
                    {getDaysRemaining(fd.followDate) !== null ? getDaysRemaining(fd.followDate) : "-"}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Upload</Label>
                <div className="flex items-center gap-2">
                  <input type="file" id={`${idPrefix}judgmentTaskFileUpload`} className="hidden" onChange={onFileSelected} />
                  <Button type="button" variant="outline" className="h-10 gap-2" onClick={() => handleFileUpload(`${idPrefix}judgmentTaskFileUpload`)}>
                    <Upload className="h-4 w-4" /> Upload File
                  </Button>
                  <Button type="button" variant="outline" size="icon" className="h-10 w-10" onClick={() => handleFileUpload(`${idPrefix}judgmentTaskFileUpload`)}>
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}

          {/* Regular Stage fields (Post Judgement) */}
          {_isRegularStage && !_isRegistrationStage && (
            <>
              {_isReceiptOfJudgment && (
                <div className="space-y-2">
                  <Label>Judgment Receipt Date</Label>
                  <Input name="judgmentReceiptDate" type="date" value={fd.judgmentReceiptDate} onChange={changeFn} className="h-10" />
                </div>
              )}
              <div className="space-y-2">
                <Label>Task</Label>
                <Select value={fd.generalTask} onValueChange={(value) => selectChangeFn("generalTask", value)}>
                  <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                  <SelectContent></SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Note</Label>
                <Input name="notes" value={fd.notes} onChange={changeFn} placeholder="Enter notes..." className="h-10 overflow-x-scroll" />
              </div>
              <div className="space-y-2">
                <Label>Follow Date</Label>
                <div className="flex gap-2">
                  <Input name="followDate" type="date" value={fd.followDate} onChange={changeFn} className="h-10 flex-1" />
                  <div className={`h-10 w-10 flex items-center justify-center border rounded-md text-sm font-medium ${getCounterColor(getDaysRemaining(fd.followDate))}`}>
                    {getDaysRemaining(fd.followDate) !== null ? getDaysRemaining(fd.followDate) : "-"}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Upload</Label>
                <div className="flex items-center gap-2">
                  <input type="file" id={`${idPrefix}postJudgementFileUpload`} className="hidden" onChange={onFileSelected} />
                  <Button type="button" variant="outline" className="h-10 gap-2" onClick={() => handleFileUpload(`${idPrefix}postJudgementFileUpload`)}>
                    <Upload className="h-4 w-4" /> Upload File
                  </Button>
                  <Button type="button" variant="outline" size="icon" className="h-10 w-10" onClick={() => handleFileUpload(`${idPrefix}postJudgementFileUpload`)}>
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}

          {/* Dispute Level - Execution + Dispute + Registration */}
          {fd.caseLevel === "execution" && fd.caseClassification === "dispute" && _isRegistrationStage && _showCaseSubStage && (
            <div className="space-y-2">
              <Label>Dispute Level</Label>
              <Select value={fd.disputeLevel} onValueChange={(value) => selectChangeFn("disputeLevel", value)}>
                <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                <SelectContent>
                  {disputeLevelOptions.map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Registration Stage - Case Status */}
          {_isRegistrationStage && _showCaseSubStage && (
            fd.caseLevel === "execution" && fd.caseClassification === "dispute"
              ? fd.disputeLevel && (
                  <div className="space-y-2">
                    <Label>Case Status</Label>
                    <div className="flex gap-2">
                      <Select value={fd.caseSubStage} onValueChange={(value) => selectChangeFn("caseSubStage", value)}>
                        <SelectTrigger className="h-10 flex-1"><SelectValue placeholder="Please Select" /></SelectTrigger>
                        <SelectContent>
                          {_getCaseSubStageOptions().map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                        </SelectContent>
                      </Select>
                      <div className="h-10 w-10 flex items-center justify-center border rounded-md bg-muted text-sm font-medium">
                        {fd.caseSubStage ? (getDaysSince(fd.caseStatusChangedDate) || 0) + 1 : "-"}
                      </div>
                    </div>
                  </div>
                )
              : (
                  <div className="space-y-2">
                    <Label>Case Status</Label>
                    <div className="flex gap-2">
                      <Select value={fd.caseSubStage} onValueChange={(value) => selectChangeFn("caseSubStage", value)}>
                        <SelectTrigger className="h-10 flex-1"><SelectValue placeholder="Please Select" /></SelectTrigger>
                        <SelectContent>
                          {_getCaseSubStageOptions().map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                        </SelectContent>
                      </Select>
                      <div className="h-10 w-10 flex items-center justify-center border rounded-md bg-muted text-sm font-medium">
                        {fd.caseSubStage ? (getDaysSince(fd.caseStatusChangedDate) || 0) + 1 : "-"}
                      </div>
                    </div>
                  </div>
                )
          )}

          {/* Registration Stage - remaining fields */}
          {_isRegistrationStage && _showCaseSubStage && fd.caseSubStage && (
            <>
              <div className="space-y-2">
                <Label>Task</Label>
                <Input value="Registration Tracking" disabled className="h-10 bg-muted" />
              </div>
              <div className="space-y-2">
                <Label>Follow Date</Label>
                <div className="flex gap-2">
                  <Input name="followDate" type="date" value={fd.followDate} onChange={changeFn} className="h-10 flex-1" />
                  <div className={`h-10 w-10 flex items-center justify-center border rounded-md text-sm font-medium ${getCounterColor(getDaysRemaining(fd.followDate))}`}>
                    {getDaysRemaining(fd.followDate) !== null ? getDaysRemaining(fd.followDate) : "-"}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Note</Label>
                <Input name="notes" value={fd.notes} onChange={changeFn} placeholder="Enter notes..." className="h-10 overflow-x-scroll" />
              </div>
              <div className="space-y-2">
                <Label>Upload</Label>
                <div className="flex items-center gap-2">
                  <input type="file" id={`${idPrefix}registrationFileUpload`} className="hidden" onChange={onFileSelected} />
                  <Button type="button" variant="outline" className="h-10 gap-2" onClick={() => handleFileUpload(`${idPrefix}registrationFileUpload`)}>
                    <Upload className="h-4 w-4" /> Upload File
                  </Button>
                  <Button type="button" variant="outline" size="icon" className="h-10 w-10" onClick={() => handleFileUpload(`${idPrefix}registrationFileUpload`)}>
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}

          {/* Military Execution fields */}
          {_isMilitaryExecution && fd.caseSubStage && (
            <>
              <div className="space-y-2">
                <Label>Follow Date</Label>
                <div className="flex gap-2">
                  <Input name="followDate" type="date" value={fd.followDate} onChange={changeFn} className="h-10 flex-1" />
                  <div className={`h-10 w-10 flex items-center justify-center border rounded-md text-sm font-medium ${getCounterColor(getDaysRemaining(fd.followDate))}`}>
                    {getDaysRemaining(fd.followDate) !== null ? getDaysRemaining(fd.followDate) : "-"}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Note</Label>
                <Input name="notes" value={fd.notes} onChange={changeFn} placeholder="Enter notes..." className="h-10 overflow-x-scroll" />
              </div>
              <div className="space-y-2">
                <Label>Upload</Label>
                <div className="flex items-center gap-2">
                  <input type="file" id={`${idPrefix}militaryExecutionFileUpload`} className="hidden" onChange={onFileSelected} />
                  <Button type="button" variant="outline" className="h-10 gap-2" onClick={() => handleFileUpload(`${idPrefix}militaryExecutionFileUpload`)}>
                    <Upload className="h-4 w-4" /> Upload File
                  </Button>
                  <Button type="button" variant="outline" size="icon" className="h-10 w-10" onClick={() => handleFileUpload(`${idPrefix}militaryExecutionFileUpload`)}>
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Uploaded Files Preview */}
        {uploadFiles.length > 0 && (
          <div className="space-y-2">
            <Label>Uploaded Files</Label>
            <div className="flex flex-wrap gap-2">
              {uploadFiles.map((file) => (
                <div key={file.id} className="flex items-center gap-2 px-3 py-2 bg-muted rounded-md text-sm">
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  <span className="max-w-[150px] truncate" title={file.name}>{file.name}</span>
                  <button type="button" onClick={() => removeUpload(file.id)} className="ml-1 text-muted-foreground hover:text-destructive transition-colors">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Confirmation Dialog for Others reason in Close Stage */}
        <Dialog open={othersOpen} onOpenChange={setOthersOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Confirm Selection</DialogTitle>
              <DialogDescription>Are you sure the reason is 'Others'?</DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button variant="outline" onClick={() => setOthersOpen(false)}>Cancel</Button>
              <Button onClick={() => { selectChangeFn("closeReason", "others"); setOthersOpen(false); }}>OK</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    );
  };
  // ── End renderCaseForm ──────────────────────────────────────────────────

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/litigation")}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="p-2 sm:p-3 rounded-xl bg-secondary">
            <Scale className="h-5 w-5 sm:h-6 sm:w-6 text-secondary-foreground" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-primary">Running Cases</h1>
            <p className="text-xs sm:text-sm text-muted-foreground">Manage litigation cases</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {saveMessage && (
            <span className="text-sm text-green-600 font-medium animate-pulse">
              {saveMessage}
            </span>
          )}
          <Button type="submit" form="case-detail-form">
            <Save className="mr-2 h-4 w-4" />
            Save
          </Button>
          {formData.caseOption === "general" && (
            <Button variant="outline" size="icon" onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Main Card */}
      <Card>
        <CardContent className="p-3 sm:p-6">
          {/* Header with navigation */}
          <div className="flex items-center justify-between border-b pb-4 mb-4 sm:mb-6">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8 sm:h-10 sm:w-10 rounded-full shrink-0"
              onClick={goToPreviousCase}
              disabled={!hasPrevious}
            >
              <ChevronLeft className="h-4 w-4 sm:h-5 sm:w-5" />
            </Button>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 text-sm sm:text-lg font-semibold text-center px-2">
              {isNewCase ? (
                <span>New Case Registration</span>
              ) : (
                <>
                  <span>{caseData?.file_no}</span>
                  <span className="hidden sm:inline">:</span>
                  <span className="truncate max-w-[100px] sm:max-w-none">{caseData?.client}</span>
                  <span className="hidden sm:inline">-</span>
                  <span className="truncate max-w-[100px] sm:max-w-none">{caseData?.opponent}</span>
                </>
              )}
            </div>

            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8 sm:h-10 sm:w-10 rounded-full shrink-0"
              onClick={goToNextCase}
              disabled={!hasNext}
            >
              <ChevronRight className="h-4 w-4 sm:h-5 sm:w-5" />
            </Button>
          </div>

          <form id="case-detail-form" onSubmit={handleSubmit}>
            <div className="flex flex-col lg:flex-row gap-4 lg:gap-8">
              {/* Case Options - Horizontal on mobile, Vertical sidebar on desktop */}
              <div className="lg:w-36 shrink-0">
                <Label className="text-sm font-medium text-muted-foreground mb-2 sm:mb-3 block">Case Option</Label>
                <div className="flex flex-wrap lg:flex-col gap-1">
                  {(isNewCase ? caseOptions.filter(o => o.value === "edit") : caseOptions).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => handleSelectChange("caseOption", option.value)}
                      className={cn(
                        "text-left px-3 py-1.5 sm:py-2 text-xs sm:text-sm rounded-md transition-colors whitespace-nowrap lg:w-full",
                        formData.caseOption === option.value
                          ? "bg-secondary text-secondary-foreground font-semibold"
                          : "hover:bg-muted bg-muted/50 lg:bg-transparent"
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Main Content Area */}
              <div className="flex-1 space-y-4 sm:space-y-6 min-w-0">
                {/* GENERAL TAB */}
                {formData.caseOption === "general" && (
                  <>
                {renderCaseForm(formData, handleChange, handleSelectChange, generalUploadedFiles, setGeneralUploadedFiles, removeUploadedFile, showOthersConfirm, setShowOthersConfirm, "")}
                </>
                )}


                {/* EDIT TAB (Basic) */}
                {formData.caseOption === "edit" && (
                  <div className="space-y-4">

                    {/* Full registration form — shown for new case only */}
                    {isNewCase && (
                      <div className="space-y-4">
                        {/* Box 1: Row 1 */}
                        <div className="border border-border/50 rounded-lg p-4 shadow-sm">
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                          <div className="space-y-2">
                            <Label>Received Date *</Label>
                            <Input
                              name="receivedDate"
                              type="date"
                              value={formData.receivedDate}
                              onChange={handleChange}
                              className="h-10"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Branch *</Label>
                            <Select
                              value={formData.branch}
                              onValueChange={(value) => handleSelectChange("branch", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Select branch" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="muscat">MUSCAT</SelectItem>
                                <SelectItem value="salalah">SALALAH</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-2">
                            <Label>Client Type *</Label>
                            <Select
                              value={formData.clientType}
                              onValueChange={(value) => handleSelectChange("clientType", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Select client type" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="banks_finance">Banks and Finance</SelectItem>
                                <SelectItem value="corporate">Company</SelectItem>
                                <SelectItem value="individual">Individual</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-2">
                            <Label>Client *</Label>
                            <Select
                              value={formData.editClient}
                              onValueChange={(value) => handleSelectChange("editClient", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Select client" />
                              </SelectTrigger>
                              <SelectContent>
                                {clientsList.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>

                        {/* Row 2: English Opponent, Arabic Opponent, Registration, Against */}
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                          <div className="space-y-2">
                            <Label>English Opponent Name *</Label>
                            <Input
                              name="opponent"
                              value={formData.opponent}
                              onChange={handleChange}
                              placeholder="Enter opponent name"
                              className="h-10"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Arabic Opponent Name</Label>
                            <Input
                              name="opponentArabic"
                              value={formData.opponentArabic}
                              onChange={handleChange}
                              placeholder="أدخل اسم الخصم"
                              dir="rtl"
                              className="h-10 text-right"
                            />
                          </div>
                          {!isNewCase && (
                          <div className="space-y-2">
                            <Label>Registration *</Label>
                            <Select
                              value={formData.editRegistration}
                              onValueChange={(value) => handleSelectChange("editRegistration", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {registrationOptions.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          )}
                          {!isNewCase && (
                          <div className="space-y-2">
                            <Label>Against</Label>
                            <Select
                              value={formData.against}
                              onValueChange={(value) => handleSelectChange("against", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {againstOptions.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          )}
                        </div>

                        {/* Nationality - shows when Against = Individual (inside Box 1) */}
                        {!isNewCase && formData.against === "individual" && (
                          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                            <div className="space-y-2">
                              <Label>Nationality</Label>
                              <Select
                                value={formData.nationality}
                                onValueChange={(value) => handleSelectChange("nationality", value)}
                              >
                                <SelectTrigger className="h-10">
                                  <SelectValue placeholder="Select nationality" />
                                </SelectTrigger>
                                <SelectContent>
                                  {countriesList.map((opt) => (
                                    <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                        )}
                        </div>

                        {/* Box 2: Reference Number, Recovery, Claim Amount */}
                        {!isNewCase && <div className="border border-border/50 rounded-lg p-4 shadow-sm">
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                          <div className="space-y-2">
                            <Label>Reference Number</Label>
                            <Input
                              name="reference"
                              value={formData.reference}
                              onChange={handleChange}
                              className="h-10"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Recovery</Label>
                            <Select
                              value={formData.recovery}
                              onValueChange={(value) => handleSelectChange("recovery", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {recoveryOptions.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          {formData.recovery === "yes" && (
                            <div className="space-y-2">
                              <Label>Claim Amount</Label>
                              <Input
                                name="recoveryClaimAmount"
                                value={formData.recoveryClaimAmount}
                                onChange={handleChange}
                                placeholder="Enter claim amount"
                                className="h-10"
                              />
                            </div>
                          )}
                        </div>
                        </div>}

                        {/* Box 3: File Supervisor, Advisor, Lawyer, Execution Officer */}
                        {!isNewCase && <div className="border border-border/50 rounded-lg p-4 shadow-sm">
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                          <div className="space-y-2">
                            <Label>File Supervisor</Label>
                            <Select
                              value={formData.fileSupervisor}
                              onValueChange={(value) => handleSelectChange("fileSupervisor", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {fileSupervisorsList.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-2">
                            <Label>Advisor</Label>
                            <Select
                              value={formData.advisor}
                              onValueChange={(value) => handleSelectChange("advisor", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {advisorsList.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-2">
                            <Label>Lawyer</Label>
                            <Select
                              value={formData.lawyer}
                              onValueChange={(value) => handleSelectChange("lawyer", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {lawyersList.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-2">
                            <Label>Execution Officer</Label>
                            <Select
                              value={formData.executionOfficer}
                              onValueChange={(value) => handleSelectChange("executionOfficer", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {executionOfficersList.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        </div>}
                      </div>
                    )}

                    {/* Fields for Banks and Finance */}
                    {!isNewCase && formData.clientType === "banks_finance" && (
                      <>
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                          {/* Received Date */}
                          <div className="space-y-2">
                            <Label>Received Date</Label>
                            <Input
                              name="receivedDate"
                              type="date"
                              value={formData.receivedDate}
                              onChange={handleChange}
                              className="h-10"
                            />
                          </div>

                          {/* Client */}
                          <div className="space-y-2">
                            <Label>Client</Label>
                            <Select
                              value={formData.editClient}
                              onValueChange={(value) => handleSelectChange("editClient", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {clientsList.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {/* Opponent */}
                          <div className="space-y-2">
                            <Label>Opponent</Label>
                            <div className="relative">
                              <Input
                                name="opponent"
                                value={formData.opponent}
                                onChange={handleChange}
                                placeholder="Opponent Name"
                                className="h-10 pr-10"
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="absolute right-0 top-0 h-10 w-10"
                                onClick={() => navigator.clipboard.writeText(formData.opponent)}
                              >
                                <Copy className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>

                          {/* Against */}
                          <div className="space-y-2">
                            <Label>Against</Label>
                            <Select
                              value={formData.against}
                              onValueChange={(value) => handleSelectChange("against", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {againstOptions.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {/* Nationality - only shows when Against = Individual */}
                          {formData.against === "individual" && (
                            <div className="space-y-2">
                              <Label>Nationality</Label>
                              <Select
                                value={formData.nationality}
                                onValueChange={(value) => handleSelectChange("nationality", value)}
                              >
                                <SelectTrigger className="h-10">
                                  <SelectValue placeholder="Please Select" />
                                </SelectTrigger>
                                <SelectContent>
                                  {nationalityOptions.map((opt) => (
                                    <SelectItem key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          )}

                          {/* Advisor */}
                          <div className="space-y-2">
                            <Label>Advisor</Label>
                            <Select
                              value={formData.advisor}
                              onValueChange={(value) => handleSelectChange("advisor", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {advisorsList.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {/* Lawyer */}
                          <div className="space-y-2">
                            <Label>Lawyer</Label>
                            <Select
                              value={formData.lawyer}
                              onValueChange={(value) => handleSelectChange("lawyer", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {lawyersList.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {/* Administrative */}
                          <div className="space-y-2">
                            <Label>Administrative</Label>
                            <Select
                              value={formData.administrative}
                              onValueChange={(value) => handleSelectChange("administrative", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {administrativeOptions.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {/* Recovery */}
                          <div className="space-y-2">
                            <Label>Recovery</Label>
                            <Select
                              value={formData.recovery}
                              onValueChange={(value) => handleSelectChange("recovery", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {recoveryOptions.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {/* Total Amount, Interest, Other - only show when Recovery = Yes */}
                          {formData.recovery === "yes" && (
                            <>
                              <div className="space-y-2">
                                <Label>Total Amount</Label>
                                <Input
                                  name="totalAmount"
                                  value={formData.totalAmount}
                                  onChange={handleChange}
                                  placeholder="Enter amount"
                                  className="h-10"
                                />
                              </div>

                              <div className="space-y-2">
                                <Label>Interest</Label>
                                <Input
                                  name="interest"
                                  value={formData.interest}
                                  onChange={handleChange}
                                  placeholder="Enter interest"
                                  className="h-10"
                                />
                              </div>

                              <div className="space-y-2">
                                <Label>Other</Label>
                                <Input
                                  name="other"
                                  value={formData.other}
                                  onChange={handleChange}
                                  className="h-10"
                                />
                              </div>
                            </>
                          )}
                        </div>

                        {/* Initial Applications section - label changes based on disputeLevel */}
                        <div className="space-y-2">
                          <Label>
                            {formData.disputeLevel === "appeal"
                              ? "Our Applications on Appeal"
                              : formData.disputeLevel === "supreme"
                                ? "Our Applications to the Supreme Court"
                                : "Initial Applications"}
                          </Label>
                          <Textarea
                            name="supremeClaimSummary"
                            value={formData.supremeClaimSummary}
                            onChange={handleChange}
                            placeholder=""
                            className="min-h-20"
                          />
                        </div>
                      </>
                    )}

                    {/* Fields for Corporate or Individual */}
                    {!isNewCase && (formData.clientType === "corporate" || formData.clientType === "individual") && (
                      <>
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                          {/* Received Date */}
                          <div className="space-y-2">
                            <Label>Received Date</Label>
                            <Input
                              name="receivedDate"
                              type="date"
                              value={formData.receivedDate}
                              onChange={handleChange}
                              className="h-10"
                            />
                          </div>

                          {/* Client */}
                          <div className="space-y-2">
                            <Label>Client</Label>
                            <Select
                              value={formData.editClient}
                              onValueChange={(value) => handleSelectChange("editClient", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {clientsList.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {/* Opponent */}
                          <div className="space-y-2">
                            <Label>Opponent</Label>
                            <div className="relative">
                              <Input
                                name="opponent"
                                value={formData.opponent}
                                onChange={handleChange}
                                placeholder="Opponent Name"
                                className="h-10 pr-10"
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="absolute right-0 top-0 h-10 w-10"
                                onClick={() => navigator.clipboard.writeText(formData.opponent)}
                              >
                                <Copy className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>

                          {/* Registration */}
                          <div className="space-y-2">
                            <Label>Registration <span className="text-red-500">*</span></Label>
                            <Select
                              value={formData.editRegistration}
                              onValueChange={(value) => handleSelectChange("editRegistration", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {registrationOptions.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {/* Against */}
                          <div className="space-y-2">
                            <Label>Against</Label>
                            <Select
                              value={formData.against}
                              onValueChange={(value) => handleSelectChange("against", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {againstOptions.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {/* Nationality - only shows when Against = Individual */}
                          {formData.against === "individual" && (
                            <div className="space-y-2">
                              <Label>Nationality</Label>
                              <Select
                                value={formData.nationality}
                                onValueChange={(value) => handleSelectChange("nationality", value)}
                              >
                                <SelectTrigger className="h-10">
                                  <SelectValue placeholder="Please Select" />
                                </SelectTrigger>
                                <SelectContent>
                                  {nationalityOptions.map((opt) => (
                                    <SelectItem key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          )}

                          {/* Reference Number */}
                          <div className="space-y-2">
                            <Label>Reference Number</Label>
                            <Input
                              name="reference"
                              value={formData.reference}
                              onChange={handleChange}
                              placeholder=""
                              className="h-10"
                            />
                          </div>

                          {/* Recovery */}
                          <div className="space-y-2">
                            <Label>Recovery</Label>
                            <Select
                              value={formData.recovery}
                              onValueChange={(value) => handleSelectChange("recovery", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {recoveryOptions.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {/* Claim Amount - shows when Recovery = Yes, before Lawyer */}
                          {formData.recovery === "yes" && (
                            <div className="space-y-2">
                              <Label>Claim Amount</Label>
                              <Input
                                name="recoveryClaimAmount"
                                value={formData.recoveryClaimAmount}
                                onChange={handleChange}
                                placeholder=""
                                className="h-10"
                              />
                            </div>
                          )}

                          {/* Advisor */}
                          <div className="space-y-2">
                            <Label>Advisor</Label>
                            <Select
                              value={formData.advisor}
                              onValueChange={(value) => handleSelectChange("advisor", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {advisorsList.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {/* Lawyer */}
                          <div className="space-y-2">
                            <Label>Lawyer</Label>
                            <Select
                              value={formData.lawyer}
                              onValueChange={(value) => handleSelectChange("lawyer", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {lawyersList.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {/* File Supervisor */}
                          <div className="space-y-2">
                            <Label>File Supervisor</Label>
                            <Select
                              value={formData.fileSupervisor}
                              onValueChange={(value) => handleSelectChange("fileSupervisor", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {fileSupervisorsList.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {/* Execution Officer */}
                          <div className="space-y-2">
                            <Label>Execution Officer</Label>
                            <Select
                              value={formData.executionOfficer}
                              onValueChange={(value) => handleSelectChange("executionOfficer", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {executionOfficersList.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                        </div>
                      </>
                    )}

                  </div>
                )}

                {/* UPLOAD TAB */}
                {formData.caseOption === "related_file" && (
                  <div className="space-y-4">
                    {/* "+ New" Button */}
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        className="h-10"
                        onClick={() => setShowRelatedFileForm(!showRelatedFileForm)}
                      >
                        <Plus className="h-4 w-4" />
                      </Button>
                    </div>

                    {/* Related File Form - shown when "+ New" clicked */}
                    {showRelatedFileForm && (
                      <>
                        {renderCaseForm(relatedFormData, relatedHandleChange, relatedHandleSelectChange, relatedUploadedFiles, setRelatedUploadedFiles, removeRelatedUploadedFile, showRelatedOthersConfirm, setShowRelatedOthersConfirm, "related-")}

                        {/* Add Related File Button */}
                        <div className="flex justify-end mt-2">
                          <Button
                            type="button"
                            variant="outline"
                            className="h-10"
                            onClick={() => {
                              setRelatedFiles(prev => [...prev, {
                                id: Date.now(),
                                fileStage: relatedFormData.fileStage || "",
                                caseLevel: relatedFormData.caseLevel || "",
                                caseType: relatedFormData.caseType || "",
                                caseClassification: relatedFormData.caseClassification || "",
                                caseStage: relatedFormData.caseStage || "",
                                caseSubStage: relatedFormData.caseSubStage || "",
                                governorate: relatedFormData.governorate || "",
                                court: relatedFormData.court || "",
                                caseNo: relatedFormData.caseNo || "",
                                notes: relatedFormData.notes || "",
                                followDate: relatedFormData.followDate || "",
                                nextSessionDate: relatedFormData.nextSessionDate || "",
                              }]);
                              setRelatedFormData({
                                fileStage: "", caseLevel: "", caseClassification: "", caseStage: "", caseType: "",
                                governorate: "", wilayat: "", court: "", caseNo: "", courtPanel: "",
                                enforcementNo: "", disputeNo: "", differentPanelNo: "", differentPanelCode: "",
                                disputeLevelNo: "", disputeLevelCode: "", caseSubStage: "",
                                beforeLitigationStatus: "", beforeLitigationNo: "", beforeLitigationCaseStatus: "",
                                disputeLevel: "", corporateType: "", corporateSearch: "", referenceNo: "",
                                registrationDate: "", reason: "", nextSessionDate: "", sessionRollTime: "",
                                followDate: "", generalTask: "follow_ups", courtNotes: "",
                                statusDate: new Date().toISOString().split('T')[0], statusCount: 0,
                                caseLevelChangedDate: new Date().toISOString().split('T')[0],
                                caseClassificationChangedDate: new Date().toISOString().split('T')[0],
                                caseStageChangedDate: new Date().toISOString().split('T')[0],
                                caseStatusChangedDate: new Date().toISOString().split('T')[0],
                                judgmentDate: "", favorable: "", judgmentReceiptDate: "", primarySentence: "",
                                notes: "", updateDate: "", update: "", closeReason: "",
                              });
                              setRelatedUploadedFiles([]);
                              setShowRelatedFileForm(false);
                            }}
                          >
                            <Plus className="h-4 w-4 mr-2" />
                            Add
                          </Button>
                        </div>
                      </>
                    )}

                    {/* Related Files Table */}
                    <div className="border rounded-lg overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-[40px]">S.R.</TableHead>
                            <TableHead className="w-[100px]">File Stage</TableHead>
                            <TableHead className="w-[90px]">Case Level</TableHead>
                            <TableHead>Case</TableHead>
                            <TableHead className="w-[110px]">Update Date</TableHead>
                            <TableHead>Update</TableHead>
                            <TableHead className="w-[110px]">Next Session</TableHead>
                            <TableHead className="w-[70px]">Action</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {relatedFiles.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                                No tasks added yet
                              </TableCell>
                            </TableRow>
                          ) : (
                            relatedFiles.map((file, index) => (
                              <TableRow key={file.id}>
                                <TableCell>
                                  <span
                                    className="text-primary font-medium cursor-pointer hover:underline"
                                    onClick={() => {
                                      setRelatedFormData(prev => ({
                                        ...prev,
                                        fileStage: file.fileStage || "",
                                        caseLevel: file.caseLevel || "",
                                        caseType: file.caseType || "",
                                        caseClassification: file.caseClassification || "",
                                        caseStage: file.caseStage || "",
                                        caseSubStage: file.caseSubStage || "",
                                        governorate: file.governorate || "",
                                        court: file.court || "",
                                        caseNo: file.caseNo || "",
                                        notes: file.notes || "",
                                        followDate: file.followDate || "",
                                        nextSessionDate: file.nextSessionDate || "",
                                      }));
                                      setShowRelatedFileForm(true);
                                      setRelatedFiles(prev => prev.filter(f => f.id !== file.id));
                                    }}
                                  >
                                    {index + 1}
                                  </span>
                                </TableCell>
                                <TableCell>{fileStages.find(o => o.value === file.fileStage)?.label || file.fileStage || "-"}</TableCell>
                                <TableCell>{caseLevels.find(o => o.value === file.caseLevel)?.label || file.caseLevel || "-"}</TableCell>
                                <TableCell className="text-xs">
                                  <div>{getCaseTypeOptions().find(o => o.value === file.caseType)?.label || file.caseType || "-"}</div>
                                  <div>{caseClassifications.find(o => o.value === file.caseClassification)?.label || file.caseClassification || "-"}</div>
                                  <div>{caseStages.find(o => o.value === file.caseStage)?.label || file.caseStage || "-"}</div>
                                  <div>{litigationStageOptions.find(o => o.value === file.caseStatus)?.label || file.caseStatus || "-"}</div>
                                </TableCell>
                                <TableCell>{file.updateDate || "-"}</TableCell>
                                <TableCell>{file.update || "-"}</TableCell>
                                <TableCell>{file.nextSession || "-"}</TableCell>
                                <TableCell>
                                  <div className="flex gap-1">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      title="Print"
                                    >
                                      <Printer className="h-4 w-4" />
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 text-destructive hover:text-destructive"
                                      onClick={() => setRelatedFiles(prev => prev.filter(f => f.id !== file.id))}
                                    >
                                      <X className="h-4 w-4" />
                                    </Button>
                                  </div>
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                )}

                {/* DEPOSIT TAB */}
                {formData.caseOption === "deposit" && (
                  <div className="space-y-4">
                    {/* "+ New" Button */}
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        className="h-10"
                        onClick={() => setShowDepositForm(!showDepositForm)}
                      >
                        <Plus className="h-4 w-4" />
                      </Button>
                    </div>

                    {/* Deposit Form - shown when "+ New" clicked */}
                    {showDepositForm && (
                      <>
                    {/* Row 1: Defendant Deposit + conditional fields (4 columns) */}
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-start">
                      {/* Defendant Deposit - always visible */}
                      <div className="space-y-2">
                        <Label>Defendant Deposit</Label>
                        <Select
                          value={formData.defendantDeposit}
                          onValueChange={(value) => handleSelectChange("defendantDeposit", value)}
                        >
                          <SelectTrigger className="h-10">
                            <SelectValue placeholder="Please Select" />
                          </SelectTrigger>
                          <SelectContent>
                            {defendantDepositOptions.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      {/* For Client's account: Deposit Date, Amount in same row */}
                      {formData.defendantDeposit === "client_acc" && (
                        <>
                          <div className="space-y-2">
                            <Label>Deposit Date</Label>
                            <Input
                              name="depositDate"
                              type="date"
                              value={formData.depositDate}
                              onChange={handleChange}
                              className="h-10"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Amount</Label>
                            <Input
                              name="depositAmount"
                              value={formData.depositAmount}
                              onChange={handleChange}
                              placeholder="Enter amount"
                              className="h-10"
                            />
                          </div>
                        </>
                      )}

                      {/* For Court account Row 1: Request Date, Amount, Court Transfer Date */}
                      {formData.defendantDeposit === "court_acc" && (
                        <>
                          <div className="space-y-2">
                            <Label>Request Date</Label>
                            <Input
                              name="requestDate"
                              type="date"
                              value={formData.requestDate}
                              onChange={handleChange}
                              className="h-10"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Amount</Label>
                            <Input
                              name="depositAmount"
                              value={formData.depositAmount}
                              onChange={handleChange}
                              placeholder="Enter amount"
                              className="h-10"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Court Transfer Date</Label>
                            <Input
                              name="courtTransferDate"
                              type="date"
                              value={formData.courtTransferDate}
                              onChange={handleChange}
                              className="h-10"
                            />
                          </div>
                        </>
                      )}
                    </div>

                    {/* Row 2 for Court account: Deposit Date */}
                    {formData.defendantDeposit === "court_acc" && (
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-start">
                        <div className="space-y-2">
                          <Label>Deposit Date</Label>
                          <Input
                            name="depositDate"
                            type="date"
                            value={formData.depositDate}
                            onChange={handleChange}
                            className="h-10"
                          />
                        </div>
                      </div>
                    )}

                    {/* Add Button - separate row for client_acc and court_acc */}
                    {(formData.defendantDeposit === "client_acc" || formData.defendantDeposit === "court_acc") && (
                      <div className="flex justify-end mt-2">
                        <Button
                          type="button"
                          variant="outline"
                          className="h-10"
                          onClick={() => {
                            setDeposits([...deposits, {
                              id: Date.now(),
                              defendantDeposit: formData.defendantDeposit,
                              requestDate: formData.requestDate || "",
                              courtTransferDate: formData.courtTransferDate || "",
                              depositDate: formData.depositDate || "",
                              amount: formData.depositAmount || ""
                            }]);
                            setFormData(prev => ({
                              ...prev,
                              requestDate: "",
                              courtTransferDate: "",
                              depositDate: "",
                              depositAmount: ""
                            }));
                            setShowDepositForm(false);
                          }}
                        >
                          <Plus className="h-4 w-4 mr-2" />
                          Add Deposit
                        </Button>
                      </div>
                    )}
                      </>
                    )}

                    {/* Deposits - Card on mobile, Table on desktop */}
                    {/* Mobile Cards */}
                    <div className="sm:hidden space-y-3">
                      {deposits.length === 0 ? (
                        <div className="border rounded-md p-6 text-center text-muted-foreground">
                          No data available
                        </div>
                      ) : (
                        [...deposits].sort((a, b) => new Date(b.depositDate || 0) - new Date(a.depositDate || 0)).map((deposit) => (
                          <div key={deposit.id} className="border rounded-md p-3 space-y-2 text-sm">
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Type:</span>
                              <span className="font-medium">{defendantDepositOptions.find(o => o.value === deposit.defendantDeposit)?.label}</span>
                            </div>
                            {deposit.requestDate && (
                              <div className="flex justify-between">
                                <span className="text-muted-foreground">Request Date:</span>
                                <span>{deposit.requestDate}</span>
                              </div>
                            )}
                            {deposit.courtTransferDate && (
                              <div className="flex justify-between">
                                <span className="text-muted-foreground">Court Transfer:</span>
                                <span>{deposit.courtTransferDate}</span>
                              </div>
                            )}
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Deposit Date:</span>
                              <span>{deposit.depositDate}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Amount:</span>
                              <span className="font-medium">{deposit.amount}</span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden sm:block border rounded-md">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-[50px]">S.R.</TableHead>
                            <TableHead>Defendant Deposit</TableHead>
                            <TableHead>Request Date</TableHead>
                            <TableHead>Court Transfer Date</TableHead>
                            <TableHead>Deposit Date</TableHead>
                            <TableHead>Amount</TableHead>
                            <TableHead>Action</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {deposits.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                                No data available in table
                              </TableCell>
                            </TableRow>
                          ) : (
                            [...deposits].sort((a, b) => new Date(b.depositDate || 0) - new Date(a.depositDate || 0)).map((deposit, index) => (
                              <TableRow key={deposit.id}>
                                <TableCell>
                                  <span
                                    className="text-primary font-medium cursor-pointer hover:underline"
                                    onClick={() => {
                                      setFormData(prev => ({
                                        ...prev,
                                        defendantDeposit: deposit.defendantDeposit,
                                        requestDate: deposit.requestDate || "",
                                        courtTransferDate: deposit.courtTransferDate || "",
                                        depositDate: deposit.depositDate || "",
                                        depositAmount: deposit.amount || "",
                                      }));
                                      setShowDepositForm(true);
                                      setDeposits(deposits.filter(d => d.id !== deposit.id));
                                    }}
                                  >
                                    {index + 1}
                                  </span>
                                </TableCell>
                                <TableCell>{defendantDepositOptions.find(o => o.value === deposit.defendantDeposit)?.label}</TableCell>
                                <TableCell>{deposit.requestDate || "-"}</TableCell>
                                <TableCell>{deposit.courtTransferDate || "-"}</TableCell>
                                <TableCell>{deposit.depositDate || "-"}</TableCell>
                                <TableCell>{deposit.amount}</TableCell>
                                <TableCell>
                                  <div className="flex gap-1">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      title="Print"
                                    >
                                      <Printer className="h-4 w-4" />
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 text-destructive hover:text-destructive"
                                      title="Delete"
                                      onClick={() => setDeposits(deposits.filter(d => d.id !== deposit.id))}
                                    >
                                      <X className="h-4 w-4" />
                                    </Button>
                                  </div>
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                )}


                {/* REQUEST/JUDGMENT TAB */}
                {formData.caseOption === "judgment" && (
                  <div className="space-y-4">
                    {/* Top row: File Level (hidden initially) + New button */}
                    {/* "+ New" / Save Button */}
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        className="h-10"
                        onClick={() => {
                          if (showJudgmentForm) {
                            // Save the entry
                            if (judgmentRequestForm.level) {
                              const levelLabel = requestJudgmentLevelOptions.find(o => o.value === judgmentRequestForm.level)?.label || "";
                              const newData = {
                                level: judgmentRequestForm.level,
                                title: levelLabel,
                                requestText: judgmentRequestForm.requestText,
                                rulingText: judgmentRequestForm.rulingText,
                                judgmentDate: judgmentRequestForm.judgmentDate,
                                judgmentReceive: judgmentRequestForm.judgmentReceive,
                                favorable: judgmentRequestForm.favorable,
                              };
                              if (editingJudgmentId) {
                                setJudgmentRequests(prev => prev.map(r =>
                                  r.id === editingJudgmentId ? { ...r, ...newData } : r
                                ));
                              } else {
                                setJudgmentRequests(prev => [...prev, { id: Date.now(), ...newData }]);
                              }
                            }
                            setJudgmentRequestForm({ level: "", requestText: "", rulingText: "", judgmentDate: "", judgmentReceive: "", favorable: "", attachment: null });
                            setEditingJudgmentId(null);
                            setShowJudgmentForm(false);
                          } else {
                            setShowJudgmentForm(true);
                          }
                        }}
                      >
                        <Plus className="h-4 w-4" />
                        {showJudgmentForm ? (editingJudgmentId ? " Update" : " Save") : ""}
                      </Button>
                    </div>

                    {/* Form fields - appear when "+ New" clicked */}
                    {showJudgmentForm && (
                      <>
                        {/* Row 1: File Level, Judgment Date, Judgment Receive, Favorable */}
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                          <div className="space-y-2">
                            <Label>File Level</Label>
                            <Select
                              value={judgmentRequestForm.level}
                              onValueChange={(value) => {
                                const existing = judgmentRequests.find(r => r.level === value);
                                if (existing) {
                                  setJudgmentRequestForm({
                                    level: existing.level,
                                    requestText: existing.requestText || "",
                                    rulingText: existing.rulingText || "",
                                    judgmentDate: existing.judgmentDate || "",
                                    judgmentReceive: existing.judgmentReceive || "",
                                    favorable: existing.favorable || "",
                                    attachment: null,
                                  });
                                  setEditingJudgmentId(existing.id);
                                } else {
                                  setJudgmentRequestForm({
                                    level: value,
                                    requestText: "",
                                    rulingText: "",
                                    judgmentDate: "",
                                    judgmentReceive: "",
                                    favorable: "",
                                    attachment: null,
                                  });
                                  setEditingJudgmentId(null);
                                }
                              }}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {requestJudgmentLevelOptions.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-2">
                            <Label>Judgment Date</Label>
                            <Input
                              type="date"
                              value={judgmentRequestForm.judgmentDate}
                              onChange={(e) => setJudgmentRequestForm(prev => ({ ...prev, judgmentDate: e.target.value }))}
                              className="h-10"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Judgment Receive</Label>
                            <Input
                              type="date"
                              value={judgmentRequestForm.judgmentReceive}
                              onChange={(e) => setJudgmentRequestForm(prev => ({ ...prev, judgmentReceive: e.target.value }))}
                              className="h-10"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Favorable</Label>
                            <Select
                              value={judgmentRequestForm.favorable}
                              onValueChange={(value) => setJudgmentRequestForm(prev => ({ ...prev, favorable: value }))}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="yes">Yes</SelectItem>
                                <SelectItem value="no">No</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        {/* Row 2: Request, Judgment */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                          <div className="space-y-2">
                            <Label>Request</Label>
                            <Textarea
                              placeholder=""
                              value={judgmentRequestForm.requestText}
                              onChange={(e) => setJudgmentRequestForm(prev => ({ ...prev, requestText: e.target.value }))}
                              rows={3}
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Judgment</Label>
                            <Textarea
                              placeholder=""
                              value={judgmentRequestForm.rulingText}
                              onChange={(e) => setJudgmentRequestForm(prev => ({ ...prev, rulingText: e.target.value }))}
                              rows={3}
                            />
                          </div>
                        </div>
                      </>
                    )}

                    {/* Request/Judgment Table */}
                    <div className="border rounded-md">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-[50px]">S.R.</TableHead>
                            <TableHead className="w-[100px]">Level</TableHead>
                            <TableHead style={{ width: "30%" }}>Request</TableHead>
                            <TableHead style={{ width: "30%" }}>Judgment</TableHead>
                            <TableHead>Judgment Date</TableHead>
                            <TableHead>Judgment Receive</TableHead>
                            <TableHead>Favorable</TableHead>
                            <TableHead className="w-[90px]">Action</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {judgmentRequests.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                                No data available in table
                              </TableCell>
                            </TableRow>
                          ) : (
                            judgmentRequests.map((entry, index) => (
                              <TableRow key={entry.id} className="cursor-pointer hover:bg-accent/50">
                                <TableCell>
                                  <span
                                    className="text-primary font-medium cursor-pointer hover:underline"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setJudgmentRequestForm({
                                        level: entry.level,
                                        requestText: entry.requestText || "",
                                        rulingText: entry.rulingText || "",
                                        judgmentDate: entry.judgmentDate || "",
                                        judgmentReceive: entry.judgmentReceive || "",
                                        favorable: entry.favorable || "",
                                        attachment: null,
                                      });
                                      setEditingJudgmentId(entry.id);
                                      setShowJudgmentForm(true);
                                    }}
                                  >
                                    {index + 1}
                                  </span>
                                </TableCell>
                                <TableCell>{entry.title}</TableCell>
                                <TableCell>{entry.requestText || "-"}</TableCell>
                                <TableCell>{entry.rulingText || "-"}</TableCell>
                                <TableCell>{entry.judgmentDate || "-"}</TableCell>
                                <TableCell>{entry.judgmentReceive || "-"}</TableCell>
                                <TableCell>{entry.favorable === "yes" ? "Yes" : entry.favorable === "no" ? "No" : "-"}</TableCell>
                                <TableCell>
                                  <div className="flex gap-1">
                                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={(e) => { e.stopPropagation(); }}>
                                      <Printer className="h-4 w-4" />
                                    </Button>
                                  </div>
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                )}

                {/* HISTORY TAB */}
                {formData.caseOption === "history" && (
                  <div className="space-y-4">
                    {/* History Header with pagination controls */}
                    <div className="flex items-center justify-end gap-2">
                      <Select defaultValue="100">
                        <SelectTrigger className="w-20 h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="10">10</SelectItem>
                          <SelectItem value="25">25</SelectItem>
                          <SelectItem value="50">50</SelectItem>
                          <SelectItem value="100">100</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button type="button" variant="outline" size="icon" className="h-9 w-9">
                        <FileText className="h-4 w-4" />
                      </Button>
                    </div>

                    {/* History Table - showing all case stages history */}
                    <div className="border rounded-lg">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-[110px]">Update Date</TableHead>
                            <TableHead className="w-[110px]">Case Level</TableHead>
                            <TableHead className="w-[110px]">Case No:</TableHead>
                            <TableHead>Update</TableHead>
                            <TableHead className="w-[110px]">Session Date</TableHead>
                            <TableHead className="w-[110px]">Attachment</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {(caseData?.history || []).length > 0 ? (
                            [...(caseData.history || [])].sort((a, b) => new Date(b.update_date) - new Date(a.update_date)).map((entry, index) => (
                              <TableRow key={entry.id || index}>
                                <TableCell className="font-medium">{entry.update_date || "-"}</TableCell>
                                <TableCell>{entry.level || "-"}</TableCell>
                                <TableCell>{entry.case_no || "-"}</TableCell>
                                <TableCell>{entry.update_notes || "-"}</TableCell>
                                <TableCell>{entry.next_date || "-"}</TableCell>
                                <TableCell>
                                  {entry.attachment ? (
                                    <Button type="button" variant="outline" size="sm" className="text-xs justify-start h-7">
                                      <FileText className="h-3 w-3 mr-1" />
                                      {entry.attachment}
                                    </Button>
                                  ) : "-"}
                                </TableCell>
                              </TableRow>
                            ))
                          ) : (
                            <TableRow>
                              <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                                No history records yet
                              </TableCell>
                            </TableRow>
                          )}
                        </TableBody>
                      </Table>
                    </div>

                  </div>
                )}

                {/* TASK TAB */}
                {formData.caseOption === "task" && (
                  <div className="space-y-4">
                    {/* "+ New" and Print Buttons */}
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="h-10"
                        onClick={() => setShowTaskForm(!showTaskForm)}
                      >
                        <Plus className="h-4 w-4" />
                      </Button>
                      <Button type="button" variant="outline" size="icon" className="h-10 w-10" onClick={() => window.print()}>
                        <Printer className="h-4 w-4" />
                      </Button>
                    </div>

                    {/* Task Form - shown when "+ New" clicked */}
                    {showTaskForm && (
                      <>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                      <div className="space-y-2">
                        <Label>Task</Label>
                        <Select
                          value={formData.generalTask || formData.taskType}
                          onValueChange={(value) => { handleSelectChange("generalTask", value); handleSelectChange("taskType", value); }}
                        >
                          <SelectTrigger className="h-10">
                            <SelectValue placeholder="Please Select" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All</SelectItem>
                            <SelectItem value="registration">Registration Tracking</SelectItem>
                            <SelectItem value="response_memo">Response Memo</SelectItem>
                            <SelectItem value="court_secretariat">Court Secretariat</SelectItem>
                            <SelectItem value="court_system">Court System</SelectItem>
                            <SelectItem value="expert_follow_up">Expert Follow-up</SelectItem>
                            <SelectItem value="enforcement_dep">Enforcement Dep.</SelectItem>
                            <SelectItem value="transfer_of_fees">Transfer of Fees</SelectItem>
                            <SelectItem value="client_response">Client Response</SelectItem>
                            <SelectItem value="meeting">Meeting</SelectItem>
                            <SelectItem value="invoice_issuance">Invoice Issuance</SelectItem>
                            <SelectItem value="file_closure">File Closure</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Follow Date</Label>
                        <div className="flex gap-2">
                          <Input
                            name="followDate"
                            type="date"
                            value={formData.followDate}
                            onChange={handleChange}
                            className="h-10 flex-1"
                          />
                          <div className={`h-10 w-10 flex items-center justify-center border rounded-md text-sm font-medium ${getCounterColor(getDaysRemaining(formData.followDate))}`}>
                            {getDaysRemaining(formData.followDate) !== null ? getDaysRemaining(formData.followDate) : "-"}
                          </div>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label>Note</Label>
                        <Input
                          name="notes"
                          value={formData.notes}
                          onChange={handleChange}
                          placeholder="Enter notes..."
                          className="h-10"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Reason for</Label>
                        <Select
                          value={formData.taskReasonFor}
                          onValueChange={(value) => handleSelectChange("taskReasonFor", value)}
                        >
                          <SelectTrigger className="h-10">
                            <SelectValue placeholder="Please Select" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="full_payment">Full payment</SelectItem>
                            <SelectItem value="settlement">Settlement</SelectItem>
                            <SelectItem value="other_reason">Other reason</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-4">
                      <div className="space-y-2">
                        <Label>File Supervisor</Label>
                        <Select
                          value={formData.fileSupervisor}
                          onValueChange={(value) => handleSelectChange("fileSupervisor", value)}
                        >
                          <SelectTrigger className="h-10">
                            <SelectValue placeholder="Please Select" />
                          </SelectTrigger>
                          <SelectContent>
                            {fileSupervisorsList.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Advisor</Label>
                        <Select
                          value={formData.advisor}
                          onValueChange={(value) => handleSelectChange("advisor", value)}
                        >
                          <SelectTrigger className="h-10">
                            <SelectValue placeholder="Please Select" />
                          </SelectTrigger>
                          <SelectContent>
                            {advisorsList.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Lawyer</Label>
                        <Select
                          value={formData.lawyer}
                          onValueChange={(value) => handleSelectChange("lawyer", value)}
                        >
                          <SelectTrigger className="h-10">
                            <SelectValue placeholder="Please Select" />
                          </SelectTrigger>
                          <SelectContent>
                            {lawyersList.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Execution Officer</Label>
                        <Select
                          value={formData.executionOfficer}
                          onValueChange={(value) => handleSelectChange("executionOfficer", value)}
                        >
                          <SelectTrigger className="h-10">
                            <SelectValue placeholder="Please Select" />
                          </SelectTrigger>
                          <SelectContent>
                            {executionOfficersList.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-4">
                      <div className="space-y-2">
                        <Label>Accountant</Label>
                        <Select
                          value={formData.accountant}
                          onValueChange={(value) => handleSelectChange("accountant", value)}
                        >
                          <SelectTrigger className="h-10">
                            <SelectValue placeholder="Please Select" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="muscat">Muscat</SelectItem>
                            <SelectItem value="salalah">Salalah</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {/* Add Task Button */}
                    <div className="flex justify-end mt-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="h-10"
                        onClick={() => {
                          setTasks([...tasks, {
                            id: Date.now(),
                            taskType: formData.taskType,
                            task: formData.generalTask,
                            followDate: formData.followDate || "",
                            note: formData.notes || "",
                            caseLevel: formData.caseLevel || "",
                            caseStage: formData.caseStage || "",
                            caseStatus: formData.caseStatus || "",
                          }]);
                          setFormData(prev => ({
                            ...prev,
                            taskType: "",
                            generalTask: "",
                            followDate: "",
                            notes: "",
                          }));
                          setShowTaskForm(false);
                        }}
                      >
                        <Plus className="h-4 w-4 mr-2" />
                        Add Task
                      </Button>
                    </div>
                      </>
                    )}

                    {/* Task Table */}
                    <div className="border rounded-lg">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-[40px]">S.R.</TableHead>
                            <TableHead className="w-[130px] whitespace-nowrap">Task</TableHead>
                            <TableHead className="w-[100px]">Follow Date</TableHead>
                            <TableHead>Note</TableHead>
                            <TableHead className="w-[150px]">Case Details</TableHead>
                            <TableHead className="w-[150px]">Stage | Status</TableHead>
                            <TableHead className="w-[70px]">Action</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {tasks.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                                No tasks added yet
                              </TableCell>
                            </TableRow>
                          ) : (
                            [...tasks].sort((a, b) => new Date(b.followDate || 0) - new Date(a.followDate || 0)).map((task, index) => (
                              <TableRow key={task.id}>
                                <TableCell>
                                  <span
                                    className="text-primary font-medium cursor-pointer hover:underline"
                                    onClick={() => {
                                      setFormData(prev => ({
                                        ...prev,
                                        taskType: task.taskType || "",
                                        generalTask: task.task,
                                        followDate: task.followDate || "",
                                        notes: task.note || "",
                                      }));
                                      setShowTaskForm(true);
                                      setTasks(tasks.filter(t => t.id !== task.id));
                                    }}
                                  >
                                    {index + 1}
                                  </span>
                                </TableCell>
                                <TableCell className="whitespace-nowrap">
                                  {task.taskType === "registration" ? "Registration Tracking" :
                                   task.taskType === "response_memo" ? "Response Memo" :
                                   task.taskType === "court_secretariat" ? "Court Secretariat" :
                                   task.taskType === "court_system" ? "Court system" :
                                   task.taskType === "expert_follow_up" ? "Expert Follow-up" :
                                   task.taskType === "enforcement_dep" ? "Enforcement Dep." :
                                   task.taskType === "transfer_of_fees" ? "Transfer of Fees" :
                                   task.taskType === "client_response" ? "Client Response" :
                                   task.taskType === "meeting" ? "Meeting" :
                                   task.taskType === "invoice_issuance" ? "Invoice Issuance" :
                                   task.taskType === "file_closure" ? "File Closure" :
                                   task.taskType || task.task || "-"}
                                </TableCell>
                                <TableCell>{task.followDate || "-"}</TableCell>
                                <TableCell>{task.note || "-"}</TableCell>
                                <TableCell>
                                  <div className="text-xs">{task.caseLevel || "-"}</div>
                                  <div className="text-xs text-muted-foreground">{task.caseStage || "-"}</div>
                                </TableCell>
                                <TableCell>
                                  <div className="text-xs">{task.caseStage || "-"}</div>
                                  <div className="text-xs text-muted-foreground">{task.caseStatus || "-"}</div>
                                </TableCell>
                                <TableCell>
                                  <div className="flex gap-1">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      title="Print"
                                    >
                                      <Printer className="h-4 w-4" />
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 text-destructive hover:text-destructive"
                                      title="Delete"
                                      onClick={() => setTasks(tasks.filter(t => t.id !== task.id))}
                                    >
                                      <X className="h-4 w-4" />
                                    </Button>
                                  </div>
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                )}

                {/* EXPENSES TAB */}
                {formData.caseOption === "expenses" && (
                  <div className="space-y-4">
                    {/* "+ New" Button */}
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        className="h-10"
                        onClick={() => setShowExpenseForm(!showExpenseForm)}
                      >
                        <Plus className="h-4 w-4" />
                      </Button>
                    </div>

                    {/* Expense Form - shown when "+ New" clicked */}
                    {showExpenseForm && (
                      <>
                    {/* Top Info Row */}
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                      <div className="space-y-2">
                        <Label>File Stage</Label>
                        <Select value={expenseForm.fileStage} onValueChange={(value) => setExpenseForm(prev => ({ ...prev, fileStage: value, caseType: "" }))}>
                          <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                          <SelectContent>
                            {fileStages.map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Case Level</Label>
                        <Select value={expenseForm.caseLevel} onValueChange={(value) => setExpenseForm(prev => ({ ...prev, caseLevel: value }))}>
                          <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                          <SelectContent>
                            {caseLevels.map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Case Type</Label>
                        <Select value={expenseForm.caseType} onValueChange={(value) => setExpenseForm(prev => ({ ...prev, caseType: value }))}>
                          <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                          <SelectContent>
                            {(expenseForm.fileStage === "investment_trade" ? investmentTradeCaseTypes : expenseForm.fileStage === "military" ? militaryCaseTypes : courtPortalCaseTypes).map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Case Classification</Label>
                        <Select value={expenseForm.caseClassification} onValueChange={(value) => setExpenseForm(prev => ({ ...prev, caseClassification: value }))}>
                          <SelectTrigger className="h-10"><SelectValue placeholder="Please Select" /></SelectTrigger>
                          <SelectContent>
                            {caseClassifications.map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    {/* Expense Form */}
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                      {/* Expenses Type */}
                      <div className="space-y-2">
                        <Label>Expenses Type</Label>
                        <Select
                          value={expenseForm.expensesType}
                          onValueChange={(value) => setExpenseForm(prev => ({ ...prev, expensesType: value, requestTypeDetail: "" }))}
                        >
                          <SelectTrigger className="h-10">
                            <SelectValue placeholder="Please Select" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="court_expenses">Court expenses</SelectItem>
                            <SelectItem value="general_expenses">General expenses</SelectItem>
                            <SelectItem value="administrative_expenses">Administrative expenses</SelectItem>
                            <SelectItem value="operational_expenses">Operational expenses</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Details */}
                      <div className="space-y-2">
                        <Label>Details</Label>
                        <Select
                          value={expenseForm.requestTypeDetail}
                          onValueChange={(value) => setExpenseForm(prev => ({ ...prev, requestTypeDetail: value }))}
                        >
                          <SelectTrigger className="h-10">
                            <SelectValue placeholder="Please Select" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="registration_fees">Registration fees</SelectItem>
                            <SelectItem value="translation">Translation</SelectItem>
                            <SelectItem value="expert_fees">Expert fees</SelectItem>
                            <SelectItem value="newspaper_publication">Newspaper Publication</SelectItem>
                            <SelectItem value="oman_post_office">Oman post office</SelectItem>
                            <SelectItem value="joinder">Joinder</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Amount */}
                      <div className="space-y-2">
                        <Label>Amount</Label>
                        <Input
                          type="text"
                          value={expenseForm.amount}
                          onChange={(e) => setExpenseForm(prev => ({ ...prev, amount: e.target.value }))}
                          placeholder=""
                          className="h-10"
                        />
                      </div>

                      {/* Pay To */}
                      <div className="space-y-2">
                        <Label>Pay To</Label>
                        <Select
                          value={expenseForm.payTo}
                          onValueChange={(value) => setExpenseForm(prev => ({ ...prev, payTo: value }))}
                        >
                          <SelectTrigger className="h-10">
                            <SelectValue placeholder="Please Select" />
                          </SelectTrigger>
                          <SelectContent>
                            {payToOptions.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                      {/* Attachment */}
                      <div className="space-y-2">
                        <Label>Attachment</Label>
                        <Input
                          type="file"
                          onChange={(e) => setExpenseForm(prev => ({ ...prev, attachment: e.target.files?.[0] || null }))}
                          className="h-10 py-0 file:h-10 file:px-3 file:border-0 file:bg-transparent file:text-sm cursor-pointer"
                        />
                      </div>

                      {/* Note */}
                      <div className="space-y-2">
                        <Label>Note</Label>
                        <Input
                          value={expenseForm.note}
                          onChange={(e) => setExpenseForm(prev => ({ ...prev, note: e.target.value }))}
                          placeholder=""
                          className="h-10"
                        />
                      </div>
                    </div>

                    {/* Add Expenses Button */}
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        className="h-10"
                        onClick={() => {
                          setExpenses([...expenses, {
                            id: Date.now(),
                            caseLevel: formData.caseLevel || "",
                            expensesType: expenseForm.expensesType,
                            payTo: expenseForm.payTo,
                            requestTypeDetail: expenseForm.requestTypeDetail,
                            amount: expenseForm.amount,
                            wdDate: new Date().toISOString().split("T")[0],
                            reason: expenseForm.note,
                            attachment: expenseForm.attachment?.name || "",
                          }]);
                          setExpenseForm({
                            expensesType: "",
                            payTo: "",
                            requestTypeDetail: "",
                            amount: "",
                            attachment: null,
                            note: "",
                          });
                          setShowExpenseForm(false);
                        }}
                      >
                        <Plus className="h-4 w-4 mr-2" />
                        Add Expenses
                      </Button>
                    </div>
                      </>
                    )}

                    {/* Expenses Table */}
                    <div className="border rounded-lg">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-[50px]">S.R.</TableHead>
                            <TableHead>Case Level</TableHead>
                            <TableHead>Pay For</TableHead>
                            <TableHead>Pay To</TableHead>
                            <TableHead>Amount</TableHead>
                            <TableHead>W/D Date</TableHead>
                            <TableHead>Reason</TableHead>
                            <TableHead>Action</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {expenses.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                                No expenses yet
                              </TableCell>
                            </TableRow>
                          ) : (
                            [...expenses].sort((a, b) => new Date(b.wdDate || 0) - new Date(a.wdDate || 0)).map((expense, index) => (
                              <TableRow key={expense.id}>
                                <TableCell>
                                  <span
                                    className="text-primary font-medium cursor-pointer hover:underline"
                                    onClick={() => {
                                      setExpenseForm({
                                        payFor: expense.payFor || "",
                                        payTo: expense.payTo || "",
                                        requestType: expense.requestType || "",
                                        requestTypeDetail: "",
                                        amount: expense.amount || "",
                                        attachment: null,
                                        note: expense.reason || "",
                                      });
                                      setShowExpenseForm(true);
                                      setExpenses(expenses.filter(e => e.id !== expense.id));
                                    }}
                                  >
                                    {index + 1}
                                  </span>
                                </TableCell>
                                <TableCell>{expense.caseLevel || "-"}</TableCell>
                                <TableCell>{payForOptions.find(o => o.value === expense.payFor)?.label || expense.payFor || "-"}</TableCell>
                                <TableCell>{payToOptions.find(o => o.value === expense.payTo)?.label || expense.payTo || "-"}</TableCell>
                                <TableCell>{expense.amount || "-"}</TableCell>
                                <TableCell>{expense.wdDate || "-"}</TableCell>
                                <TableCell>{expense.reason || "-"}</TableCell>
                                <TableCell>
                                  <div className="flex gap-1">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      title="Print"
                                    >
                                      <Printer className="h-4 w-4" />
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 text-destructive hover:text-destructive"
                                      title="Delete"
                                      onClick={() => setExpenses(expenses.filter(e => e.id !== expense.id))}
                                    >
                                      <X className="h-4 w-4" />
                                    </Button>
                                  </div>
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                )}

                {/* INVOICE TAB */}
                {/* INVOICE TAB */}
                {formData.caseOption === "invoice" && (
                  <div className="space-y-4">
                    {/* "+ New" Button - always visible */}
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        className="h-10"
                        onClick={() => { setShowInvoiceForm(!showInvoiceForm); setEditingInvoice(false); }}
                      >
                        <Plus className="h-4 w-4" />
                      </Button>
                    </div>

                    {/* Invoice Form - shown when "+ New" clicked */}
                    {showInvoiceForm && (
                      <>
                        {/* Row 1 */}
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                          <div className="space-y-2">
                            <Label>Invoice Date</Label>
                            <Input
                              name="invoiceDate"
                              type="date"
                              value={formData.invoiceDate}
                              onChange={handleChange}
                              className="h-10"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Claim Amount</Label>
                            <Input
                              name="invoiceClaimAmount"
                              value={formData.invoiceClaimAmount}
                              onChange={handleChange}
                              placeholder=""
                              className="h-10"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Reference Number</Label>
                            <Input
                              name="invoiceReferenceNumber"
                              value={formData.invoiceReferenceNumber}
                              onChange={handleChange}
                              placeholder=""
                              className="h-10"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Expected Fees</Label>
                            <Input
                              name="invoiceExpectedFees"
                              value={formData.invoiceExpectedFees}
                              onChange={handleChange}
                              placeholder="if addit one time it will be fixed"
                              className="h-10"
                            />
                          </div>
                        </div>

                        {/* Row 2 */}
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                          <div className="space-y-2">
                            <Label>File Stage</Label>
                            <Select
                              value={formData.invoiceFileStage || formData.fileStage}
                              onValueChange={(value) => handleSelectChange("invoiceFileStage", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {fileStages.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-2">
                            <Label>Case Level</Label>
                            <Select
                              value={formData.invoiceCaseLevel}
                              onValueChange={(value) => handleSelectChange("invoiceCaseLevel", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {caseLevels.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-2">
                            <Label>Description</Label>
                            <Select
                              value={formData.invoiceDescription}
                              onValueChange={(value) => {
                                handleSelectChange("invoiceDescription", value);
                                handleSelectChange("invoiceDetails", "");
                              }}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="please select" />
                              </SelectTrigger>
                              <SelectContent>
                                {invoiceDescriptionOptions.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-2">
                            <Label>Details</Label>
                            <Select
                              value={formData.invoiceDetails}
                              onValueChange={(value) => handleSelectChange("invoiceDetails", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                {(formData.invoiceDescription === "court_expenses" ? invoiceDetailsCourtExpenses : formData.invoiceDescription === "lawyer_fee" ? invoiceDetailsLawyerFee : []).map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>

                        {/* Row 3: Explanation, Invoice Amount, VAT, Total Amount */}
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                          <div className="space-y-2">
                            <Label>Explanation</Label>
                            <Input
                              name="invoiceExplanation"
                              value={formData.invoiceExplanation}
                              onChange={handleChange}
                              placeholder=""
                              className="h-10"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Invoice Amount</Label>
                            <Input
                              name="invoiceAmount"
                              value={formData.invoiceAmount}
                              onChange={handleChange}
                              placeholder=""
                              className="h-10"
                            />
                          </div>
                          {!(formData.invoiceDescription === "court_expenses" && (formData.invoiceDetails === "registration_fees" || formData.invoiceDetails === "expert_fees" || formData.invoiceDetails === "joinder")) && (
                            <>
                              <div className="space-y-2">
                                <Label>VAT 5 %</Label>
                                <Input
                                  name="invoiceVAT"
                                  value={formData.invoiceAmount ? (parseFloat(formData.invoiceAmount) * 0.05).toFixed(3) : ""}
                                  readOnly
                                  placeholder=""
                                  className="h-10 bg-muted"
                                />
                              </div>
                              <div className="space-y-2">
                                <Label>Total Amount</Label>
                                <Input
                                  name="invoiceTotalAmount"
                                  value={formData.invoiceAmount ? (parseFloat(formData.invoiceAmount) + parseFloat(formData.invoiceAmount) * 0.05).toFixed(3) : ""}
                                  readOnly
                                  placeholder=""
                                  className="h-10 bg-muted"
                                />
                              </div>
                            </>
                          )}
                          <div className="space-y-2">
                            <Label>Remarks</Label>
                            <Input
                              name="invoiceRemarks"
                              value={formData.invoiceRemarks}
                              onChange={handleChange}
                              placeholder=""
                              className="h-10"
                            />
                          </div>
                        </div>

                        {/* Invoice Status (only when editing) */}
                        {editingInvoice && (
                          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                            <div className="space-y-2">
                              <Label>Invoice Status</Label>
                              <Select
                                value={formData.invoiceStatus}
                                onValueChange={(value) => handleSelectChange("invoiceStatus", value)}
                              >
                                <SelectTrigger className="h-10">
                                  <SelectValue placeholder="Please Select" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="paid">Paid</SelectItem>
                                  <SelectItem value="payment_pending">Payment Pending</SelectItem>
                                  <SelectItem value="cancel_invoice">Cancel Invoice</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                        )}

                        {/* Payment Date & Method when Status = Paid */}
                        {editingInvoice && formData.invoiceStatus === "paid" && (
                          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                            <div className="space-y-2">
                              <Label>Payment Date</Label>
                              <Input
                                name="invoicePaymentDate"
                                type="date"
                                value={formData.invoicePaymentDate}
                                onChange={handleChange}
                                className="h-10"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label>Payment Method</Label>
                              <Select
                                value={formData.invoicePaymentMethod}
                                onValueChange={(value) => handleSelectChange("invoicePaymentMethod", value)}
                              >
                                <SelectTrigger className="h-10">
                                  <SelectValue placeholder="Please Select" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="account_transfer">Account Transfer</SelectItem>
                                  <SelectItem value="cash">Cash</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                        )}

                        {/* Add Invoice Button */}
                        <div className="flex justify-end">
                          <Button
                            type="button"
                            variant="outline"
                            className="h-10"
                            onClick={() => {
                              if (formData.invoiceDate) {
                                const statusLabel = formData.invoiceStatus === "paid" ? "Paid" : formData.invoiceStatus === "payment_pending" ? "Payment Pending" : formData.invoiceStatus === "cancel_invoice" ? "Cancel Invoice" : "Pending";
                                setInvoiceRecords(prev => [...prev, {
                                  id: Date.now(),
                                  invoiceNo: `INV-${invoiceRecords.length + 1}`,
                                  invoiceDate: formData.invoiceDate,
                                  claimAmount: formData.invoiceClaimAmount,
                                  referenceNumber: formData.invoiceReferenceNumber,
                                  expectedFees: formData.invoiceExpectedFees,
                                  fileStage: formData.invoiceFileStage || formData.fileStage,
                                  caseLevel: caseLevels.find(o => o.value === formData.invoiceCaseLevel)?.label || formData.invoiceCaseLevel,
                                  caseLevelValue: formData.invoiceCaseLevel,
                                  description: invoiceDescriptionOptions.find(o => o.value === formData.invoiceDescription)?.label || formData.invoiceDescription,
                                  details: formData.invoiceDetails,
                                  explanation: formData.invoiceExplanation,
                                  invoiceAmount: formData.invoiceAmount,
                                  vat: formData.invoiceVAT,
                                  totalAmount: formData.invoiceTotalAmount,
                                  remarks: formData.invoiceRemarks,
                                  invoiceStatus: statusLabel,
                                  paymentDate: formData.invoicePaymentDate,
                                  paymentMethod: formData.invoicePaymentMethod === "account_transfer" ? "Account Transfer" : formData.invoicePaymentMethod === "cash" ? "Cash" : "",
                                }]);
                                setFormData(prev => ({
                                  ...prev,
                                  invoiceDate: "",
                                  invoiceClaimAmount: "",
                                  invoiceReferenceNumber: "",
                                  invoiceExpectedFees: "",
                                  invoiceFileStage: "",
                                  invoiceCaseLevel: "",
                                  invoiceDescription: "",
                                  invoiceDetails: "",
                                  invoiceExplanation: "",
                                  invoiceAmount: "",
                                  invoiceVAT: "",
                                  invoiceTotalAmount: "",
                                  invoiceRemarks: "",
                                  invoiceStatus: "",
                                  invoicePaymentDate: "",
                                  invoicePaymentMethod: "",
                                }));
                                setShowInvoiceForm(false);
                                setEditingInvoice(false);
                              }
                            }}
                          >
                            <Plus className="h-4 w-4 mr-2" />
                            Add Invoice
                          </Button>
                        </div>
                      </>
                    )}

                    {/* Invoice Records Table - Always Visible */}
                    <div className="border rounded-lg">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Invoice No</TableHead>
                            <TableHead>Invoice Date</TableHead>
                            <TableHead>Case Level</TableHead>
                            <TableHead>Explanation</TableHead>
                            <TableHead>Details</TableHead>
                            <TableHead>Invoice Status</TableHead>
                            <TableHead>Action</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {invoiceRecords.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                                No data available in table
                              </TableCell>
                            </TableRow>
                          ) : (
                            invoiceRecords.map((record) => (
                              <TableRow key={record.id}>
                                <TableCell>{record.invoiceNo || "-"}</TableCell>
                                <TableCell>{record.invoiceDate || "-"}</TableCell>
                                <TableCell>{record.caseLevel || "-"}</TableCell>
                                <TableCell>{record.explanation || "-"}</TableCell>
                                <TableCell>{record.details || "-"}</TableCell>
                                <TableCell>{record.invoiceStatus || "-"}</TableCell>
                                <TableCell>
                                  <div className="flex gap-1">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      title="Edit"
                                      onClick={() => {
                                        const statusVal = record.invoiceStatus === "Paid" ? "paid" : record.invoiceStatus === "Payment Pending" ? "payment_pending" : record.invoiceStatus === "Cancel Invoice" ? "cancel_invoice" : "";
                                        const methodVal = record.paymentMethod === "Account Transfer" ? "account_transfer" : record.paymentMethod === "Cash" ? "cash" : "";
                                        setFormData(prev => ({
                                          ...prev,
                                          invoiceDate: record.invoiceDate || "",
                                          invoiceClaimAmount: record.claimAmount || "",
                                          invoiceReferenceNumber: record.referenceNumber || "",
                                          invoiceExpectedFees: record.expectedFees || "",
                                          invoiceFileStage: record.fileStage || "",
                                          invoiceCaseLevel: record.caseLevelValue || "",
                                          invoiceDescription: record.description || "",
                                          invoiceDetails: record.details || "",
                                          invoiceExplanation: record.explanation || "",
                                          invoiceAmount: record.invoiceAmount || "",
                                          invoiceVAT: record.vat || "",
                                          invoiceTotalAmount: record.totalAmount || "",
                                          invoiceRemarks: record.remarks || "",
                                          invoiceStatus: statusVal,
                                          invoicePaymentDate: record.paymentDate || "",
                                          invoicePaymentMethod: methodVal,
                                        }));
                                        setInvoiceRecords(prev => prev.filter(r => r.id !== record.id));
                                        setShowInvoiceForm(true);
                                        setEditingInvoice(true);
                                      }}
                                    >
                                      <Pencil className="h-4 w-4" />
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      title="Print"
                                    >
                                      <Printer className="h-4 w-4" />
                                    </Button>
                                  </div>
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                )}

                {/* CLOSE TAB */}
                {formData.caseOption === "close" && (
                  <div className="space-y-4">
                    {/* "+ New" Button */}
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        className="h-10"
                        onClick={() => setShowCloseNewForm(!showCloseNewForm)}
                      >
                        <Plus className="h-4 w-4" />
                      </Button>
                    </div>

                    {/* Close Form - shown when "+ New" clicked */}
                    {showCloseNewForm && (
                      <>
                        {/* Row 1: Close Date, Type of closure, Reason for, Task */}
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                          <div className="space-y-2">
                            <Label>Close Date</Label>
                            <Input
                              name="closeDate"
                              type="date"
                              value={formData.closeDate}
                              onChange={handleChange}
                              className="h-10"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Type of closure</Label>
                            <Select
                              value={formData.closeType}
                              onValueChange={(value) => handleSelectChange("closeType", value)}
                            >
                              <SelectTrigger className="h-10">
                                <SelectValue placeholder="Please Select" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="close_file">Close file</SelectItem>
                                <SelectItem value="partial_payment">Partial payment</SelectItem>
                                <SelectItem value="final_closure">Final closure</SelectItem>
                                <SelectItem value="reopen_file">Reopen file</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          {(formData.closeType === "partial_payment" || formData.closeType === "final_closure") && (
                            <div className="space-y-2">
                              <Label>Reason for</Label>
                              <Select
                                value={formData.closeReasonFor}
                                onValueChange={(value) => handleSelectChange("closeReasonFor", value)}
                              >
                                <SelectTrigger className="h-10">
                                  <SelectValue placeholder="Please Select" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="full_payment">Full payment</SelectItem>
                                  <SelectItem value="settlement">Settlement</SelectItem>
                                  <SelectItem value="other_reason">Other reason</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          )}
                          {formData.closeType === "partial_payment" && (
                            <div className="space-y-2">
                              <Label>Task</Label>
                              <Select
                                value={formData.closeTask}
                                onValueChange={(value) => handleSelectChange("closeTask", value)}
                              >
                                <SelectTrigger className="h-10">
                                  <SelectValue placeholder="Please Select" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="registration">Registration Tracking</SelectItem>
                                  <SelectItem value="response_memo">Response Memo</SelectItem>
                                  <SelectItem value="court_secretariat">Court Secretariat</SelectItem>
                                  <SelectItem value="court_system">Court System</SelectItem>
                                  <SelectItem value="expert_follow_up">Expert Follow-up</SelectItem>
                                  <SelectItem value="enforcement_dep">Enforcement Dep.</SelectItem>
                                  <SelectItem value="transfer_of_fees">Transfer of Fees</SelectItem>
                                  <SelectItem value="client_response">Client Response</SelectItem>
                                  <SelectItem value="meeting">Meeting</SelectItem>
                                  <SelectItem value="invoice_issuance">Invoice Issuance</SelectItem>
                                  <SelectItem value="file_closure">File Closure</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          )}
                        </div>
                        {/* Row 2: Follow Date, Note, Accountant - only for Partial payment */}
                        {formData.closeType === "partial_payment" && (
                          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                            <div className="space-y-2">
                              <Label>Follow Date</Label>
                              <Input
                                name="closeFollowDate"
                                type="date"
                                value={formData.closeFollowDate}
                                onChange={handleChange}
                                className="h-10"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label>Note</Label>
                              <Input
                                name="closeNote"
                                value={formData.closeNote}
                                onChange={handleChange}
                                placeholder="Enter notes..."
                                className="h-10"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label>Accountant</Label>
                              <Select
                                value={formData.closeAccountant}
                                onValueChange={(value) => handleSelectChange("closeAccountant", value)}
                              >
                                <SelectTrigger className="h-10">
                                  <SelectValue placeholder="Please Select" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="muscat">Muscat</SelectItem>
                                  <SelectItem value="salalah">Salalah</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                        )}
                      </>
                    )}

                    {/* Close Records Table */}
                    <div className="border rounded-lg">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Close Date</TableHead>
                            <TableHead>Reason for</TableHead>
                            <TableHead>Claim Amount</TableHead>
                            <TableHead>Update Date</TableHead>
                            <TableHead>Update</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {closeRecords.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                                No close records yet
                              </TableCell>
                            </TableRow>
                          ) : (
                            [...closeRecords].sort((a, b) => new Date(b.closeDate || 0) - new Date(a.closeDate || 0)).map((record) => (
                              <TableRow key={record.id}>
                                <TableCell>{record.closeDate || "-"}</TableCell>
                                <TableCell>{closeReasonOptions.find(o => o.value === record.closeReason)?.label || record.closeReason || "-"}</TableCell>
                                <TableCell>{record.claimAmount || "-"}</TableCell>
                                <TableCell>{record.updateDate || "-"}</TableCell>
                                <TableCell>{record.update || "-"}</TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>

                    {/* Confirmation Dialog for Others */}
                    <Dialog open={showOthersConfirm} onOpenChange={setShowOthersConfirm}>
                      <DialogContent className="sm:max-w-md">
                        <DialogHeader>
                          <DialogTitle>Confirm Selection</DialogTitle>
                          <DialogDescription>
                            Are you sure the reason is 'Others'?
                          </DialogDescription>
                        </DialogHeader>
                        <DialogFooter className="gap-2 sm:gap-0">
                          <Button
                            variant="outline"
                            onClick={() => setShowOthersConfirm(false)}
                          >
                            Cancel
                          </Button>
                          <Button
                            onClick={() => {
                              handleSelectChange("closeReason", "others");
                              setShowOthersConfirm(false);
                            }}
                          >
                            OK
                          </Button>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>
                  </div>
                )}
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* UPDATE DATE and UPDATE - Separate Card - Only show on General tab */}
      {formData.caseOption === "general" && (
        <Card className="mt-4">
          <CardContent className="p-4 sm:p-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="space-y-2">
                <Label className="uppercase text-xs font-semibold text-muted-foreground">Update Date</Label>
                <Input
                  name="updateDate"
                  type="date"
                  value={formData.updateDate}
                  onChange={handleChange}
                  className="h-10"
                />
              </div>
              <div className="space-y-2 md:col-span-3">
                <Label className="uppercase text-xs font-semibold text-muted-foreground">Update</Label>
                <Textarea
                  name="update"
                  value={formData.update}
                  onChange={(e) => {
                    handleChange(e);
                    // Auto-expand textarea
                    e.target.style.height = 'auto';
                    e.target.style.height = e.target.scrollHeight + 'px';
                  }}
                  placeholder="Enter update notes..."
                  className="min-h-[20px] rounded-2 overflow-y-auto h-[40px] max-h-[150px] resize-none focus:ring-0 focus:ring-offset-0 focus-visible:ring-0 focus-visible:ring-offset-0 focus:border-input"
                  style={{ height: 'auto' }}
                />
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
