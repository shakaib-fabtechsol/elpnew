import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import ProfileLayout from "@/components/shared/ProfileLayout";
import { notify } from "@/lib/api/notice";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Building2, FileSignature, Folder, FolderOpen, History, IdCard, Receipt, Scale, User, UserRound } from "lucide-react";
import ContextualSidebar from "@/components/shared/ContextualSidebar";
import { PaperAvatar } from "@/components/shared/SidebarLogos";
import { keptClients, pictureOf, readClients } from "@/lib/clients/clientList";
import { InlineWindows } from "@/lib/clients/context";
import ClientForm from "./ClientForm";
import ClientStatusDialog from "./ClientStatusDialog";
import ConflictReview from "./ConflictReview";
import ChangeHistory from "@/components/shared/ChangeHistory";
import { clientsApi } from "@/lib/api/modules/clients";
import {
  CasesWindow,
  ContractsWindow,
  InvoicesWindow,
  LegalDocumentsWindow,
  OtherDocumentsWindow,
} from "./ClientWindows";

/** The sides of a client's file, in the SADEED Contextual Sidebar. */
const SECTIONS = [
  { key: "info", label: "Client Information", icon: IdCard },
  {
    key: "contracts",
    label: "Contracts",
    icon: FileSignature,
    window: ContractsWindow,
  },
  {
    key: "legal",
    label: "Legal Documents",
    icon: Scale,
    window: LegalDocumentsWindow,
  },
  {
    key: "other",
    label: "Other Documents",
    icon: FolderOpen,
    window: OtherDocumentsWindow,
  },
  { key: "cases", label: "Cases", icon: Folder, window: CasesWindow },
  { key: "invoices", label: "Invoices", icon: Receipt, window: InvoicesWindow },
  { key: "history", label: "Change History", icon: History, window: ClientHistory },
];

/** Every change to the client's details, kept with who made it and when (Part II 8). */
function ClientHistory({ client }) {
  return <ChangeHistory load={() => clientsApi.history(client.id)} note="Every change made to this client's details, newest first" />;
}

/**
 * A client's own page: the SADEED Contextual Sidebar, as on Employee Profile,
 * with Client Information (Add New Client's six steps, each saved on its own)
 * and the client's contracts, documents, cases and invoices beside it.
 */
export default function ClientPage() {
  const { id } = useParams();
  const [query, setQuery] = useSearchParams();
  const navigate = useNavigate();
  const section =
    SECTIONS.find((one) => one.key === query.get("section")) || SECTIONS[0];
  const find = (list) => list?.find((one) => one.id === Number(id)) || null;
  const [client, setClient] = useState(() => find(keptClients()));

  useEffect(() => {
    let live = true;
    readClients()
      .then((list) => live && setClient(find(list)))
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read again only for another client
  }, [id]);

  const select = (key) =>
    setQuery(key === "info" ? {} : { section: key }, { replace: true });

  // Make Inactive / Make Active, at the end of the page's title row: checked,
  // with a reason, and kept in the client's status history (Part II 7.1, 7.2).
  const [changingStatus, setChangingStatus] = useState(false);
  const statusChanged = (saved) => {
    setClient((was) => ({ ...was, ...saved }));
    notify(saved.status === "Inactive" ? "The client is now inactive." : "The client is active again.", "success");
  };

  const Window = section.window;
  return (
    <ProfileLayout
      icon={UserRound}
      title="Client Profile"
      note="Client details, documents, cases and invoices"
      action={
        client && (
          <Button type="button" variant="cancel" onClick={() => setChangingStatus(true)}>
            {client.status === "Active" ? "Make Inactive" : "Make Active"}
          </Button>
        )
      }
      crumbs={["Administration", "Clients", section.label]}
      sidebar={
        <ContextualSidebar
          key={id}
          id={"client-" + id}
          backTo="/clients"
          backLabel="Back to Clients"
          title={client?.name || "Client"}
          code={client?.clientNo}
          status={client?.status}
          statusTone={client?.status === "Active" ? "positive" : undefined}
          photo={
            <PaperAvatar
              paper={pictureOf(client)}
              icon={client?.type === "Individual" ? User : Building2}
            />
          }
          active={section.key}
          onSelect={select}
          groups={SECTIONS.map(({ key, label, icon }) => ({
            key,
            label,
            icon,
            link: true,
          }))}
        />
      }
    >
      {Window ? (
        client && (
          <InlineWindows.Provider value>
            <Window
              key={section.key}
              client={client}
              onClose={() => select("info")}
            />
          </InlineWindows.Provider>
        )
      ) : (
        <>
          {/* A possible conflict found when the client was added, for an authorised lawyer to decide (Part II 7). */}
          <ConflictReview key={"conflicts-" + id} clientId={Number(id)} />
          <ClientForm
            key={id}
            headless
            clientId={Number(id)}
            initialStep={query.get("step")}
            onClose={() => navigate("/clients")}
            onSaved={(saved) =>
              saved && setClient((was) => ({ ...was, ...saved }))
            }
          />
        </>
      )}
      <ClientStatusDialog
        client={client}
        open={changingStatus}
        onClose={() => setChangingStatus(false)}
        onChanged={statusChanged}
      />
    </ProfileLayout>
  );
}
