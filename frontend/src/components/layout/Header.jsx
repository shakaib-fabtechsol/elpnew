import { useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";
import { signOut } from "@/lib/api/session";
import {
  ChevronDown,
  Clock,
  Settings,
  LogOut,
  KeyRound,
  UserCircle,
  Menu,
  Search,
  SlidersHorizontal,
  LayoutDashboard,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { useFirm, firmDisplayName } from "@/lib/firm/context";
import { useFirmLogoUrl } from "@/components/shared/SidebarLogos";
import { useLanguage, LANGUAGES } from "@/lib/language/context";
import { navModules, placeOf } from "@/lib/navigation";
import NotificationBell from "./NotificationBell";
import SmartActions from "./SmartActions";
import GlobalLauncher from "./GlobalLauncher";
import logo from "@/assets/logonew.jpeg";
import logoWhite from "@/assets/logo-white.png";
import { shortName } from "@/lib/shortName";

/** SADEED's mark. Height is set; the width follows the artwork. */
function Logo({ className, light = false }) {
  return (
    <img
      src={light ? logoWhite : logo}
      alt="SADEED"
      className={cn("h-[60px] w-[190px] shrink-0 object-contain", className)}
    />
  );
}

/**
 * Header navigation: the modules on the header's row, and the selected
 * module's pages as tabs on the row beneath it. Both are read from
 * `navModules` (lib/navigation.js) - a page is added there, and nothing here
 * has to change.
 */

/**
 * The person signed in, and what their own menu offers.
 *
 * Kept apart from `navModules` on purpose: these belong to the reader, not
 * to the firm's records, and they do not change with whichever employee
 * record happens to be on screen.
 */
// Whoever signed in (filled by lib/api/session.js on sign-in).
const signedInName = () => CURRENT_USER.name || "";

/** First letter of the first name and of the last, for the avatar. */
function initials(name) {
  const words = name.trim().split(/\s+/);
  const first = words[0]?.[0] || "";
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return (first + last).toUpperCase();
}

const ACCOUNT_LINKS = [
  { label: "My Profile", path: "/my-profile", icon: UserCircle },
  { label: "Change Password", path: "/settings/password", icon: KeyRound },
  // The signed-in user's own working record: My Profile, on its Daily
  // Activities section.
  { label: "Activity Review", path: "/my-profile", state: { section: "daily" }, icon: Clock },
  { label: "Firm Profile", path: "/settings/firm", icon: Settings },
  { label: "System Settings", path: "/settings/system", icon: SlidersHorizontal },
];


export default function Header() {
  const { pathname } = useLocation();
  const { firmInfo } = useFirm();
  const { language, setLanguage } = useLanguage();
  // Firm Branding (Part II 11): the firm's own logo and the name its
  // workspace goes by, in the language being read.
  const firmLogo = useFirmLogoUrl();
  const firmName = firmDisplayName(firmInfo, language);
  // The Global Launcher: opened by the search icon, and by Ctrl + K where
  // the page has no list search of its own.
  const [launcher, setLauncher] = useState(false);

  // The module and the tab the open page sits under - none on the Dashboard
  // or on the reader's own pages.
  const place = placeOf(pathname);

  /*
   * The tab row starts directly under the open module: its first tab's left
   * edge (right edge, right to left) on the module button's, so the row
   * moves as Litigation, Legal Services, Finance or Administration is
   * chosen. Where that would run the row off the far side it moves back just
   * enough, never past the page's own margin; only when the row is wider
   * than the screen does it scroll. Without the module buttons (a narrow
   * screen) the row is centred, as before.
   */
  const moduleLinks = useRef({});
  const tabNav = useRef(null);
  const tabList = useRef(null);
  const [tabStart, setTabStart] = useState(null);
  const activeKey = place?.module?.key;
  useLayoutEffect(() => {
    const nav = tabNav.current;
    const list = tabList.current;
    if (!nav || !list) return undefined;
    const PAD = 16; // the row's own margin, px-4
    const measure = () => {
      const link = moduleLinks.current[activeKey];
      // Hidden below xl: nothing to line up with.
      if (!link || !link.offsetParent) {
        setTabStart(null);
        return;
      }
      const rtl = getComputedStyle(nav).direction === "rtl";
      const navBox = nav.getBoundingClientRect();
      const linkBox = link.getBoundingClientRect();
      const wanted = rtl ? navBox.right - linkBox.right : linkBox.left - navBox.left;
      // The list's width includes its own end margin (pe-4).
      const room = nav.clientWidth - list.offsetWidth;
      setTabStart(Math.round(Math.max(PAD, Math.min(wanted, room))));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    observer.observe(list);
    const link = moduleLinks.current[activeKey];
    if (link) observer.observe(link);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [activeKey]);

  return (
    // The header row in muted navy (#354F6B), the open module a lighter
    // navy (#506780), everything on it white; the tab row under it white.
    <header className="fixed top-0 start-0 end-0 z-50 border-b border-container-border bg-card">
      <div className="flex h-[72px] items-center bg-[#354F6B] px-4 text-white md:px-7">
        {/* Mobile Menu: every module, with its tabs under it. */}
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="me-2 text-white hover:bg-white/10 hover:text-white xl:hidden">
              <Menu className="h-5 w-5" />
              <span className="sr-only">Toggle menu</span>
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 overflow-y-auto p-0">
            <SheetHeader className="p-4 border-b">
              <SheetTitle>
                <Logo />
              </SheetTitle>
            </SheetHeader>
            <nav className="flex flex-col p-2">
              <SheetClose asChild>
                <Link
                  to="/dashboard"
                  className={cn(
                    "flex items-center gap-3 px-4 py-3 rounded-md text-nowrap text-sm font-medium transition-colors",
                    pathname === "/dashboard"
                      ? "bg-primary text-primary-foreground"
                      : "text-primary hover:bg-secondary"
                  )}
                >
                  <LayoutDashboard className="h-4 w-4 shrink-0" />
                  Dashboard
                </Link>
              </SheetClose>
              {navModules.map((module) => (
                <div key={module.key} className="mt-2">
                  <p className="flex items-center gap-2 px-4 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <module.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {module.name}
                  </p>
                  {module.tabs.map((tab) => {
                    const active = place?.tab === tab;
                    return (
                      <SheetClose asChild key={tab.path}>
                        <Link
                          to={tab.path}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "flex items-center mt-1 gap-3 px-4 py-3 ps-10 rounded-md text-nowrap text-sm font-medium transition-colors",
                            active
                              ? "bg-primary text-primary-foreground"
                              : "text-primary hover:bg-secondary"
                          )}
                        >
                          {tab.name}
                        </Link>
                      </SheetClose>
                    );
                  })}
                </div>
              ))}
              <Separator className="my-4" />
              <Link
                to="/my-profile"
                className="flex items-center gap-3 px-4 py-3 rounded-md text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-secondary-foreground transition-colors"
              >
                <UserCircle className="h-4 w-4" />
                My Profile
              </Link>
              <Link
                to="/settings/password"
                className="flex items-center gap-3 px-4 py-3 rounded-md text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-secondary-foreground transition-colors"
              >
                <KeyRound className="h-4 w-4" />
                Change Password
              </Link>
              <button
                onClick={() => signOut()}
                className="flex items-center gap-3 px-4 py-3 rounded-md text-sm font-medium text-destructive hover:bg-destructive/10 transition-colors"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </nav>
          </SheetContent>
        </Sheet>

        {/* SADEED Logo | Firm Logo | Firm Display Name (Part II 11). The
            SADEED logo is kept small so the firm's own identity leads; it is
            still the way back to the Dashboard. */}
        <Link to="/" className="flex shrink-0 items-center" title="Dashboard">
          <Logo light className="h-[60px] w-[112px]" />
        </Link>

        {/* The firm's logo, shown whole on a white tile so a dark logo still
            reads on the navy bar, then its display name. The name is the first
            thing to go when the row runs short: it shows below 1280px (where
            the modules sit in the menu button) and again from 1536px, and is
            hidden beside the full module menu at 1280-1535px. With no logo
            the group, and its divider, go with the name. */}
        <div
          className={cn(
            "ms-3 flex min-w-0 items-center gap-3 border-s border-white/25 ps-3",
            !firmLogo && "hidden lg:flex xl:hidden 2xl:flex"
          )}
        >
          {firmLogo && (
            <span className="flex h-11 max-w-[96px] shrink-0 items-center justify-center rounded-md bg-white px-1.5 py-1">
              <img src={firmLogo} alt={firmName ? firmName + " logo" : "Firm logo"} className="max-h-full max-w-full object-contain" />
            </span>
          )}
          {firmName && (
            <span
              dir="auto"
              title={firmName}
              className="hidden max-w-[220px] truncate text-[16px]/[20px] font-semibold text-white lg:block xl:hidden 2xl:block"
            >
              {firmName}
            </span>
          )}
        </div>

        {/* The modules. Each is a plain link to its first tab - no menus:
            the selected module's pages are the row of tabs under the header.
            The selected one is filled navy. */}
        {/* From 1280px: below it the modules, Create, search, alerts and the
            user do not all fit on one row (a 1024px tablet or small laptop),
            so the menu button holds the modules instead (Part I 1.1). */}
        <nav aria-label="Modules" className="ms-6 hidden items-center gap-2 xl:flex">
          {navModules.map((module) => {
            const active = place?.module === module;
            return (
              <Link
                key={module.key}
                ref={(node) => {
                  moduleLinks.current[module.key] = node;
                }}
                to={module.tabs[0].path}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-11 items-center gap-2.5 whitespace-nowrap rounded-lg px-4 text-[16px]/[20px] font-semibold transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  active ? "bg-[#506780] text-white" : "text-white hover:bg-white/10"
                )}
              >
                <module.icon strokeWidth={1.75} className="size-[22px] shrink-0" aria-hidden="true" />
                {module.name}
              </Link>
            );
          })}
        </nav>

        {/* Spacer - push user to right */}
        <div className="flex-1" />

        {/* Smart Add and Smart Request: adding anything, from every page. */}
        <SmartActions />

        <span aria-hidden="true" className="mx-3 hidden h-8 w-px bg-white/25 sm:block" />

        {/* Search: the Global Launcher. */}
        <Button
          variant="ghost"
          size="icon"
          className="me-1 hover:bg-white/10"
          title="Global Search"
          onClick={() => setLauncher(true)}
        >
          <Search className="size-5 text-white" aria-hidden="true" />
          <span className="sr-only">Search</span>
        </Button>
        <GlobalLauncher open={launcher} onOpenChange={setLauncher} />

        {/* Papers running out: the one thing here that asks for something
            to be done. */}
        <NotificationBell />

        {/* The account menu.
            The name and every action in here belong to the person signed in.
            They do not change with whichever employee record is on screen. */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            {/* One button, not a row of them: the avatar, the name and the
                chevron are all the same target. */}
            <button
              type="button"
              className={cn(
                "ms-2 flex h-[50px] items-center gap-[10px] rounded-md px-2.5 transition-colors",
                "bg-transparent hover:bg-white/10",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                "data-[state=open]:bg-white/10",
                "group"
              )}
            >
              {/* Fixed fill on purpose: the avatar stands for one person, so
                  it keeps its colour whatever the page around it is doing. */}
              <span className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-[#DCE6EB] text-[12px]/[1] font-semibold text-primary">
                {initials(signedInName() || "?")}
              </span>
              {/* The name where there is room: not beside the full module
                  menu until 1440px, where it would wrap onto two lines. */}
              <span className="hidden whitespace-nowrap text-[14px]/[20px] font-semibold text-white sm:inline-block xl:hidden min-[1440px]:inline-block">
                {shortName(signedInName())}
              </span>
              <ChevronDown
                strokeWidth={1.5}
                aria-hidden="true"
                className="size-3 shrink-0 text-white transition-transform duration-[160ms] ease-out group-data-[state=open]:rotate-180 motion-reduce:transition-none"
              />
            </button>
          </DropdownMenuTrigger>

          {/* 270px, 8px of padding, cornered at 10px and ended against the
              trigger - the one panel geometry the header is drawn to. */}
          <DropdownMenuContent
            align="end"
            sideOffset={6}
            className="w-[270px] rounded-container border border-container-border bg-card p-2 shadow-md"
          >
            {ACCOUNT_LINKS.map((item) => (
              <DropdownMenuItem key={item.label} asChild className="p-0 focus:bg-transparent">
                <Link
                  to={item.path}
                  state={item.state}
                  className="flex h-[44px] w-full cursor-pointer items-center gap-2.5 rounded-[6px] px-2.5 text-[15px]/[20px] font-semibold text-primary transition-colors hover:bg-menu-hover focus:bg-menu-hover"
                >
                  <item.icon strokeWidth={1.5} className="size-[18px] shrink-0 text-menu-icon" />
                  {item.label}
                </Link>
              </DropdownMenuItem>
            ))}

            <DropdownMenuSeparator className="my-[10px] bg-container-border" />

            {/* Both languages stay on screen with the current one marked,
                rather than one button that swaps what it says. */}
            <DropdownMenuLabel className="px-2.5 py-0 pb-1.5 text-[13px]/[18px] font-semibold uppercase tracking-wide text-muted-foreground">
              Language
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup value={language} onValueChange={setLanguage}>
              {LANGUAGES.map((option) => (
                <DropdownMenuRadioItem
                  key={option.code}
                  value={option.code}
                  className="h-[44px] cursor-pointer rounded-[6px] pe-2.5 text-[15px]/[20px] font-medium text-primary transition-colors hover:bg-menu-hover focus:bg-menu-hover"
                >
                  {/* The ring is always drawn; the dot above it is what the
                      indicator fills in once this is the chosen language. */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute start-2 size-3.5 rounded-full border border-field-border"
                  />
                  {option.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>

            <DropdownMenuSeparator className="my-[10px] bg-container-border" />

            {/* Navy like every other row: signing out is the way out, not a
                destructive act that needs a warning colour. */}
            <DropdownMenuItem
              onClick={() => signOut()}
              className="flex h-[44px] cursor-pointer items-center gap-2.5 rounded-[6px] px-2.5 text-[15px]/[20px] font-semibold text-primary transition-colors hover:bg-menu-hover focus:bg-menu-hover"
            >
              <LogOut strokeWidth={1.5} className="size-[18px] shrink-0 text-menu-icon" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* The selected module's pages, as tabs under the header: starting
          under the open module (see tabStart above), a thin rule between
          them, the open one in navy and underlined. The white runs the full
          width of the page. */}
      {place && (
        <nav
          ref={tabNav}
          aria-label={place.module.name}
          className="h-12 w-full overflow-x-auto bg-white"
        >
          <ul
            ref={tabList}
            className={cn("flex h-full w-max items-center", tabStart === null ? "mx-auto px-4" : "pe-4")}
            style={tabStart === null ? undefined : { marginInlineStart: tabStart }}
          >
            {place.module.tabs.map((tab, index) => {
              const active = place.tab === tab;
              return (
                <li key={tab.path} className="flex h-full items-center">
                  {index > 0 && (
                    <span aria-hidden="true" className="h-5 w-px bg-container-border" />
                  )}
                  <Link
                    to={tab.path}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative flex h-full items-center whitespace-nowrap px-6 text-[16px]/[20px] text-[#35495A] transition-colors",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                      active
                        ? "font-bold after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-full after:bg-[#354F6B]"
                        : "font-medium hover:bg-menu-hover"
                    )}
                  >
                    {tab.name}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </header>
  );
}
