import UploadIcon from "@/components/shared/UploadIcon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RECEIVING_BANKS, BANK_BRANCHES, ACCOUNT_TYPES } from "@/lib/constants";

/**
 * The fields a firm bank account is made of - moved here from the Firm
 * Profile's Bank Accounts section when Banking took the accounts over.
 */

/** Every field on the bank form is required, so the mark is part of the label. */
function FieldLabel({ htmlFor, children }) {
  return (
    <Label htmlFor={htmlFor}>
      {children}
      
    </Label>
  );
}

/**
 * Reads a picked logo into the record itself.
 *
 * The file travels with the account rather than as a reference to somebody's
 * disk, so the mark does not go blank the moment the page is reloaded.
 */
function readLogo(file, set) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => set("logo", String(reader.result));
  reader.readAsDataURL(file);
}

/** The fields a bank account is made of. */
export default function BankAccountFields({ draft, set }) {
  return (
    <div className="form-grid">
      <div className="space-y-2">
        <FieldLabel htmlFor="bankName">Bank Name</FieldLabel>
        <div className="flex gap-2">
          <Select
            value={draft.bankName}
            onValueChange={(value) => set("bankName", value)}
          >
            <SelectTrigger id="bankName">
              <SelectValue placeholder="Select Bank" />
            </SelectTrigger>
            <SelectContent>
              {RECEIVING_BANKS.map((bank) => (
                <SelectItem key={bank} value={bank}>
                  {bank}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {/* Beside the bank it belongs to, not in a field of its own: the
              logo describes the bank name, so it sits with it. */}
          {draft.logo ? (
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="shrink-0 overflow-hidden border-green-600 p-1 hover:border-destructive"
              title="Bank logo attached - click to remove"
              onClick={() => set("logo", "")}
            >
              <img
                src={draft.logo}
                alt=""
                className="h-full w-full object-contain"
              />
              <span className="sr-only">Logo attached. Remove it.</span>
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="shrink-0"
              title="Upload bank logo"
              asChild
            >
              <label className="cursor-pointer">
                <UploadIcon className="h-4 w-4" />
                <span className="sr-only">Upload bank logo</span>
                <Input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => readLogo(e.target.files[0], set)}
                />
              </label>
            </Button>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <FieldLabel htmlFor="bankBranch">Bank Branch</FieldLabel>
        <Select
          value={draft.bankBranch}
          onValueChange={(value) => set("bankBranch", value)}
        >
          <SelectTrigger id="bankBranch">
            <SelectValue placeholder="Enter Bank Branch" />
          </SelectTrigger>
          <SelectContent>
            {BANK_BRANCHES.map((branch) => (
              <SelectItem key={branch} value={branch}>
                {branch}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <FieldLabel htmlFor="accountName">Account Name</FieldLabel>
        <Input
          id="accountName"
          value={draft.accountName}
          onChange={(e) => set("accountName", e.target.value)}
          placeholder="Enter Account Name"
        />
      </div>

      <div className="space-y-2">
        <FieldLabel htmlFor="accountNumber">Account Number</FieldLabel>
        <Input
          id="accountNumber"
          value={draft.accountNumber}
          onChange={(e) => set("accountNumber", e.target.value)}
          placeholder="Enter Account Number"
        />
      </div>

      <div className="space-y-2">
        <FieldLabel htmlFor="iban">IBAN</FieldLabel>
        <Input
          id="iban"
          value={draft.iban}
          onChange={(e) => set("iban", e.target.value)}
          placeholder="Enter IBAN"
        />
      </div>

      <div className="space-y-2">
        <FieldLabel htmlFor="openingBalance">Opening Balance</FieldLabel>
        <Input
          id="openingBalance"
          type="number"
          min="0"
          step="0.001"
          value={draft.openingBalance}
          onChange={(e) => set("openingBalance", e.target.value)}
          placeholder="Enter Opening Balance"
        />
      </div>

      <div className="space-y-2">
        <FieldLabel htmlFor="accountType">Account Type</FieldLabel>
        <Select
          value={draft.accountType}
          onValueChange={(value) => set("accountType", value)}
        >
          <SelectTrigger id="accountType">
            <SelectValue placeholder="Select Account Type" />
          </SelectTrigger>
          <SelectContent>
            {ACCOUNT_TYPES.map((type) => (
              <SelectItem key={type} value={type}>
                {type}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <FieldLabel htmlFor="accountStatus">Account Status</FieldLabel>
        <Select
          value={draft.active ? "Active" : "Inactive"}
          onValueChange={(value) => set("active", value === "Active")}
        >
          <SelectTrigger id="accountStatus">
            <SelectValue placeholder="Select Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="Active">Active</SelectItem>
            <SelectItem value="Inactive">Inactive</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
