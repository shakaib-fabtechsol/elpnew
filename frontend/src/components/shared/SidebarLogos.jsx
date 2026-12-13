import { Building2 } from "lucide-react";
import { SidebarAvatar } from "@/components/shared/ContextualSidebar";
import { useFirm } from "@/lib/firm/context";
import { usePaperPhoto } from "@/pages/employees/EmployeePhoto";

/**
 * The logos at the head of the SADEED Contextual Sidebar: a picture on file
 * where there is one, the record's icon where there is not.
 */
export function PaperAvatar({ paper, icon }) {
  return <SidebarAvatar src={usePaperPhoto(paper)} icon={icon} />;
}

/** The latest of a list of papers, by upload. */
const latestPaper = (papers = []) =>
  [...papers]
    .filter((paper) => paper.fileUrl || paper.downloadPath)
    .sort((a, b) => String(b.uploadedAt).localeCompare(String(a.uploadedAt)) || b.id - a.id)[0] || null;

/** The firm's own logo, as uploaded in Firm Profile. */
export function FirmLogo() {
  const { firmDocuments = [] } = useFirm();
  return <PaperAvatar paper={latestPaper(firmDocuments.filter((paper) => paper.type === "logo"))} icon={Building2} />;
}
