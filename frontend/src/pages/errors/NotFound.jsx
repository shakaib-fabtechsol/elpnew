import { useNavigate } from "react-router-dom";
import { FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Any address SADEED has no page for: said plainly, never a blank screen. */
export default function NotFound() {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-20 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-slate-100 text-muted-foreground">
        <FileQuestion className="size-7" strokeWidth={1.5} aria-hidden="true" />
      </span>
      <h1 className="text-xl font-semibold text-primary">Page not found</h1>
      <p className="max-w-md text-sm text-muted-foreground">This page does not exist or is not ready yet.</p>
      <div className="mt-2 flex gap-2">
        <Button variant="outline" onClick={() => navigate(-1)}>Go Back</Button>
        <Button variant="navy" onClick={() => navigate("/")}>Dashboard</Button>
      </div>
    </div>
  );
}
