import { Building2 } from "lucide-react";
import { SidebarAvatar } from "@/components/shared/ContextualSidebar";
import { useFirm } from "@/lib/firm/context";
import { isPersonPhoto, usePaperPhoto } from "@/pages/employees/EmployeePhoto";

/**
 * The logos at the head of the SADEED Contextual Sidebar: a picture on file
 * where there is one, the record's icon where there is not.
 */
export function PaperAvatar({ paper, icon }) {
  return <SidebarAvatar src={usePaperPhoto(paper)} icon={icon} photo={isPersonPhoto(paper)} />;
}

/** The latest of a list of papers, by upload. */
const latestPaper = (papers = []) =>
  [...papers]
    .filter((paper) => paper.fileUrl || paper.downloadPath)
    .sort((a, b) => String(b.uploadedAt).localeCompare(String(a.uploadedAt)) || b.id - a.id)[0] || null;

/** The firm's logo paper on file (Firm Profile's logo card), or null. */
export function useFirmLogoPaper() {
  const { firmDocuments = [] } = useFirm();
  return latestPaper(firmDocuments.filter((paper) => paper.type === "logo"));
}

/** The firm's own logo, as uploaded in Firm Profile. */
export function FirmLogo() {
  return <PaperAvatar paper={useFirmLogoPaper()} icon={Building2} />;
}

/** The firm's logo as an image address, "" while there is none (the header's). */
export const useFirmLogoUrl = () => usePaperPhoto(useFirmLogoPaper());
