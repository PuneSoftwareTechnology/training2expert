import { useState, useEffect, useCallback } from "react";
import { NavLink, useNavigate, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  ClipboardList,
  Users,
  BarChart3,
  QrCode,
  ListChecks,
  DollarSign,
  TrendingUp,
  Briefcase,
  ShieldCheck,
  FileText,
  FolderClosed,
  ChevronDown,
  LogOut,
  Menu,
  ChevronLeft,
  Settings,
  BookOpen,
  UserCog,
  UserCheck,
  Wallet,
  Receipt,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/auth.store";
import { useUiStore } from "@/store/ui.store";
import { useRole } from "@/hooks/useRole";
import { ROUTES } from "@/constants/routes";
import { ROLE_LABELS } from "@/constants/roles";
import { canAccessAdminRoute } from "@/constants/access";

interface NavLeaf {
  type?: "leaf";
  label: string;
  path: string;
  icon: React.ReactNode;
}

interface NavGroup {
  type: "group";
  label: string;
  icon: React.ReactNode;
  children: NavLeaf[];
}

type NavItem = NavLeaf | NavGroup;

/**
 * Expanded sidebar width in px (desktop and the mobile slide-out, which uses
 * the matching w-56 class). 224 is about the narrowest that keeps nested labels
 * like "Enrollment Figures" on one line.
 */
const SIDEBAR_WIDTH = 224;

const NAV_ITEMS: NavItem[] = [
  {
    label: "Enquiry",
    path: ROUTES.ADMIN_ENQUIRY,
    icon: <ClipboardList className="h-4 w-4" />,
  },
  {
    label: "Enrollment",
    path: ROUTES.ADMIN_ENROLLMENT,
    icon: <Users className="h-4 w-4" />,
  },
  {
    label: "QR Code",
    path: ROUTES.ADMIN_QR_CODE,
    icon: <QrCode className="h-4 w-4" />,
  },
  {
    label: "Trainers",
    path: ROUTES.ADMIN_TRAINERS,
    icon: <UserCog className="h-4 w-4" />,
  },
  {
    label: "Trainer Payments",
    path: ROUTES.ADMIN_TRAINER_PAYMENTS,
    icon: <Wallet className="h-4 w-4" />,
  },
  {
    // Lists, templates and accounts that feed the rest of the portal. Children
    // are still filtered per role: admins see Access Management, Tests and
    // Resume Templates; interns see only Access Management.
    type: "group",
    label: "Manage",
    icon: <Settings className="h-4 w-4" />,
    children: [
      {
        label: "Access Management",
        path: ROUTES.ADMIN_ACCESS_MANAGEMENT,
        icon: <ShieldCheck className="h-4 w-4" />,
      },
      {
        label: "Assignee",
        path: ROUTES.ADMIN_ASSIGNEES,
        icon: <UserCheck className="h-4 w-4" />,
      },
      {
        label: "Courses",
        path: ROUTES.ADMIN_COURSES,
        icon: <BookOpen className="h-4 w-4" />,
      },
      {
        label: "QR Management",
        path: ROUTES.ADMIN_QR_MANAGEMENT,
        icon: <QrCode className="h-4 w-4" />,
      },
      {
        label: "Tests",
        path: ROUTES.ADMIN_TESTS,
        icon: <FileText className="h-4 w-4" />,
      },
      {
        label: "Resume Templates",
        path: ROUTES.ADMIN_RESUME_TEMPLATES,
        icon: <FileText className="h-4 w-4" />,
      },
    ],
  },
  {
    type: "group",
    label: "Reports",
    icon: <FolderClosed className="h-4 w-4" />,
    children: [
      {
        label: "Dashboard",
        path: ROUTES.ADMIN_DASHBOARD,
        icon: <LayoutDashboard className="h-4 w-4" />,
      },
      {
        label: "Enquiry Figures",
        path: ROUTES.ADMIN_ENQUIRY_FIGURES,
        icon: <TrendingUp className="h-4 w-4" />,
      },
      {
        label: "Enrollment Figures",
        path: ROUTES.ADMIN_ENROLLMENT_FIGURES,
        icon: <TrendingUp className="h-4 w-4" />,
      },
      {
        label: "Fee Dues",
        path: ROUTES.ADMIN_FEE_DUES,
        icon: <DollarSign className="h-4 w-4" />,
      },
      {
        label: "Trainer payments",
        path: ROUTES.ADMIN_TRAINER_PAYMENT_FIGURES,
        icon: <Wallet className="h-4 w-4" />,
      },
      {
        label: "Trainer TDS report",
        path: ROUTES.ADMIN_TRAINER_TDS_FIGURES,
        icon: <Receipt className="h-4 w-4" />,
      },
      {
        label: "Recruiter Shortlist",
        path: ROUTES.ADMIN_RECRUITER_SHORTLIST,
        icon: <ListChecks className="h-4 w-4" />,
      },
      {
        label: "Placement Reports",
        path: ROUTES.ADMIN_PLACEMENT_REPORTS,
        icon: <Briefcase className="h-4 w-4" />,
      },
      {
        label: "Candidate Reports",
        path: ROUTES.ADMIN_CANDIDATE_FILTER,
        icon: <BarChart3 className="h-4 w-4" />,
      },
    ],
  },
];

interface AdminLayoutProps {
  children: ReactNode;
}

function pathMatchesChildren(pathname: string, children: NavLeaf[]) {
  return children.some(
    (c) => pathname === c.path || pathname.startsWith(c.path + "/"),
  );
}

function computeAutoOpenGroups(pathname: string): Set<string> {
  const next = new Set<string>();
  for (const item of NAV_ITEMS) {
    if (item.type === "group" && pathMatchesChildren(pathname, item.children)) {
      next.add(item.label);
    }
  }
  return next;
}

export function AdminLayout({ children }: AdminLayoutProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const logout = useAuthStore((s) => s.logout);
  const user = useAuthStore((s) => s.user);
  const { sidebarCollapsed, toggleSidebar } = useUiStore();
  const { role } = useRole();
  const roleLabel = (role && ROLE_LABELS[role]) || "Admin";
  const [showLogout, setShowLogout] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Set<string>>(() =>
    computeAutoOpenGroups(window.location.pathname),
  );

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 768px)");
    setIsMobile(mq.matches);
    const handler = (e: MediaQueryListEvent) => {
      setIsMobile(e.matches);
      if (e.matches) setMobileMenuOpen(false);
    };
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  useEffect(() => {
    setOpenGroups(computeAutoOpenGroups(location.pathname));
  }, [location.pathname]);

  const closeMobileMenu = useCallback(() => setMobileMenuOpen(false), []);

  const handleLogout = () => {
    logout();
    navigate(ROUTES.LOGIN, { replace: true });
  };

  // Visibility comes straight from the shared route/role map, so the sidebar
  // can never show a link that the route guard would then refuse.
  const isVisible = (item: NavLeaf) => canAccessAdminRoute(item.path, role);

  const filteredItems = NAV_ITEMS.flatMap((item): NavItem[] => {
    if (item.type === "group") {
      const children = item.children.filter(isVisible);
      if (children.length === 0) return [];
      return [{ ...item, children }];
    }
    return isVisible(item) ? [item] : [];
  });

  const handleGroupClick = (label: string) => {
    if (!isMobile && sidebarCollapsed) {
      toggleSidebar();
      setOpenGroups((prev) => new Set(prev).add(label));
      return;
    }
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  };

  const renderLeaf = (item: NavLeaf, opts?: { nested?: boolean }) => (
    <NavLink
      key={item.path}
      to={item.path}
      onClick={isMobile ? closeMobileMenu : undefined}
      className={({ isActive }) =>
        cn(
          "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
          isActive
            ? "bg-sidebar-accent text-sidebar-primary"
            : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
          !opts?.nested &&
            !isMobile &&
            sidebarCollapsed &&
            "justify-center px-2",
        )
      }
      title={
        !opts?.nested && !isMobile && sidebarCollapsed ? item.label : undefined
      }
    >
      {item.icon}
      {(opts?.nested || isMobile || !sidebarCollapsed) && (
        <span>{item.label}</span>
      )}
    </NavLink>
  );

  const renderGroup = (item: NavGroup) => {
    const isOpen = openGroups.has(item.label);
    const showLabels = isMobile || !sidebarCollapsed;
    return (
      <div key={item.label} className="flex flex-col">
        <button
          type="button"
          onClick={() => handleGroupClick(item.label)}
          className={cn(
            "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
            "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
            !showLabels && "justify-center px-2",
          )}
          title={!showLabels ? item.label : undefined}
          aria-expanded={isOpen}
        >
          {item.icon}
          {showLabels && (
            <>
              <span className="flex-1 text-left">{item.label}</span>
              <ChevronDown
                className={cn(
                  "h-4 w-4 transition-transform",
                  isOpen && "rotate-180",
                )}
              />
            </>
          )}
        </button>
        {isOpen && showLabels && (
          <div className="ml-4 mt-1 flex flex-col gap-1 border-l border-sidebar-border pl-2">
            {item.children.map((child) => renderLeaf(child, { nested: true }))}
          </div>
        )}
      </div>
    );
  };

  const sidebarContent = (
    <>
      <div className="flex h-14 shrink-0 items-center justify-between px-4">
        {(isMobile || !sidebarCollapsed) && (
          <h1 className="text-lg font-bold text-sidebar-primary">
            Training2Expert {roleLabel}
          </h1>
        )}
        {isMobile ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={closeMobileMenu}
            className="h-8 w-8 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          >
            <X className="h-4 w-4" />
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleSidebar}
            className="h-8 w-8 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          >
            {sidebarCollapsed ? (
              <Menu className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </Button>
        )}
      </div>

      <Separator className="shrink-0 bg-sidebar-border" />

      <ScrollArea
        type="auto"
        className="min-h-0 flex-1 px-2 py-2 [&_[data-slot=scroll-area-thumb]]:bg-sidebar-border"
      >
        <nav className="flex flex-col gap-1 pb-2">
          {filteredItems.map((item) =>
            item.type === "group" ? renderGroup(item) : renderLeaf(item),
          )}
        </nav>
      </ScrollArea>

      <Separator className="shrink-0 bg-sidebar-border" />

      <div className="shrink-0 p-2">
        {(isMobile || !sidebarCollapsed) && user && (
          <p className="mb-2 truncate px-3 text-xs text-sidebar-foreground/60">
            {user.name} (
            {user.role
              .replace("_", " ")
              .toLowerCase()
              .replace(/\b\w/g, (l) => l.toUpperCase())}
            )
          </p>
        )}
        <Button
          variant="ghost"
          onClick={() => setShowLogout(true)}
          className={cn(
            "w-full text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-destructive",
            !isMobile && sidebarCollapsed
              ? "justify-center px-2"
              : "justify-start gap-3 px-3",
          )}
        >
          <LogOut className="h-4 w-4" />
          {(isMobile || !sidebarCollapsed) && <span>Logout</span>}
        </Button>
      </div>
    </>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Desktop sidebar */}
      {!isMobile && (
        <motion.aside
          animate={{ width: sidebarCollapsed ? 64 : SIDEBAR_WIDTH }}
          transition={{ duration: 0.2, ease: "easeInOut" }}
          className="hidden md:flex h-full min-h-0 flex-col overflow-hidden border-r border-sidebar-border bg-sidebar text-sidebar-foreground"
        >
          {sidebarContent}
        </motion.aside>
      )}

      {/* Mobile header */}
      {isMobile && (
        <header className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b bg-sidebar px-4 text-sidebar-foreground">
          <h1 className="text-lg font-bold text-sidebar-primary">
            Training2Expert {roleLabel}
          </h1>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileMenuOpen(true)}
            className="h-8 w-8 text-sidebar-foreground hover:bg-sidebar-accent"
          >
            <Menu className="h-4 w-4" />
          </Button>
        </header>
      )}

      {/* Mobile sidebar overlay */}
      <AnimatePresence>
        {isMobile && mobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-black"
              onClick={closeMobileMenu}
            />
            <motion.aside
              initial={{ x: -SIDEBAR_WIDTH }}
              animate={{ x: 0 }}
              exit={{ x: -SIDEBAR_WIDTH }}
              transition={{ duration: 0.2, ease: "easeInOut" }}
              className="fixed inset-y-0 left-0 z-50 flex w-56 min-h-0 flex-col overflow-hidden bg-sidebar text-sidebar-foreground shadow-xl"
            >
              {sidebarContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <main className={cn("flex-1 overflow-auto", isMobile && "pt-14")}>
        <div className="p-6">{children}</div>
      </main>

      {/* Logout confirmation */}
      <AlertDialog open={showLogout} onOpenChange={setShowLogout}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Are you sure you want to logout?
            </AlertDialogTitle>
            <AlertDialogDescription>
              You will need to sign in again to access your account.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleLogout}>Logout</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
