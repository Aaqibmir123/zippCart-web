"use client";
import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  House,
  Menu,
  Package,
  Settings2,
  ShoppingBag,
  Star,
  Store,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "../../auth/auth-provider";
import { LogoutButton } from "../../auth/logout-button";
import styles from "./seller-workspace.module.css";

const navigation = [
  { label: "Home", href: "/seller", icon: House, group: "Workspace" },
  { label: "Orders", href: "/seller/orders", icon: ShoppingBag },
  { label: "Products", href: "/seller/products", icon: Package },
  { label: "Payouts & earnings", href: "/seller/earnings", icon: Wallet },
  { label: "Reviews", href: "/seller/reviews", icon: Star },
  {
    label: "Notifications",
    href: "/seller/notifications",
    icon: Bell,
    group: "Manage",
  },
  { label: "Store details", href: "/seller/store", icon: Store },
  { label: "Account settings", href: "/seller/settings", icon: Settings2 },
];

export function SellerSidebar({
  storeName,
  category,
  application,
  collapsed,
  onCollapse,
}: {
  storeName?: string;
  category?: string;
  application: boolean;
  collapsed: boolean;
  onCollapse: () => void;
}) {
  const pathname = usePathname();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  function closeMenu(restoreFocus = false) {
    drawer.current?.close();
    setOpen(false);
    if (restoreFocus) menuTrigger.current?.focus();
  }
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const element = drawer.current;
    if (element && !element.open) element.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      element?.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);
  const section =
    navigation.find(({ href }) =>
      href === "/seller"
        ? pathname === href
        : pathname === href || pathname.startsWith(href + "/"),
    )?.label ?? "Your store";
  const content = (
    <>
      <Link
        href={application ? "/seller/application" : "/seller"}
        prefetch={false}
        onClick={() => closeMenu()}
        className={styles.brand}
        aria-label="ZippCart Seller home"
      >
        <span className={styles.brandMark}>
          <ShoppingBag size={19} aria-hidden="true" />
        </span>
        <span className={styles.brandName}>
          ZippCart<small>Seller workspace</small>
        </span>
      </Link>
      <Link
        href={application ? "/seller/application" : "/seller/store"}
        prefetch={false}
        onClick={() => closeMenu()}
        title={storeName || "Your store"}
        className={styles.store}
      >
        <span className={styles.storeIcon}>
          <Store size={18} aria-hidden="true" />
        </span>
        <span className={styles.storeText}>
          <strong>{storeName || "Your store"}</strong>
          <small>{category || "Store details"}</small>
        </span>
      </Link>
      <nav aria-label="seller dashboard" className={styles.nav}>
        {navigation.map(({ label, href: destination, icon: Icon, group }) => {
          const href =
            application && destination === "/seller/settings"
              ? "/account/settings"
              : destination;
          const active =
            href === "/seller"
              ? pathname === href
              : pathname === href || pathname.startsWith(href + "/");
          return (
            <Fragment key={href}>
              {group && <p className={styles.navGroup}>{group}</p>}
              <Link
                href={href}
                prefetch={false}
                onClick={() => closeMenu()}
                title={label}
                aria-label={label}
                aria-current={active ? "page" : undefined}
                className={styles.navLink}
              >
                <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
                <span className={styles.navLabel}>{label}</span>
              </Link>
            </Fragment>
          );
        })}
      </nav>
      <div className={styles.footer}>
        <LogoutButton />
        <button
          type="button"
          onClick={onCollapse}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={`${styles.iconButton} ${styles.collapse}`}
        >
          {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
        </button>
      </div>
    </>
  );
  return (
    <>
      <aside aria-label="Seller sidebar" className={styles.sidebar}>
        {content}
      </aside>
      <header className={styles.header}>
        <button
          ref={menuTrigger}
          type="button"
          aria-label="Open seller menu"
          aria-expanded={open}
          aria-controls="seller-mobile-menu"
          onClick={() => setOpen(true)}
          className={`${styles.iconButton} ${styles.menuButton}`}
        >
          <Menu size={20} aria-hidden="true" />
        </button>
        <div className={styles.headerTitle}>
          <strong>{application ? "Store registration" : section}</strong>
          <span>{storeName || "Seller workspace"}</span>
        </div>
        {!application && (
          <Link
            href="/seller/notifications"
            prefetch={false}
            aria-label="Open notifications"
            className={styles.headerLink}
          >
            <Bell size={19} aria-hidden="true" />
          </Link>
        )}
        <Link
          href={application ? "/account/settings" : "/seller/settings"}
          prefetch={false}
          aria-label="Your account"
          className={styles.avatar}
        >
          {(user?.fullName?.trim().slice(0, 1) || "S").toUpperCase()}
        </Link>
      </header>
      {open && (
        <dialog
          id="seller-mobile-menu"
          ref={drawer}
          aria-label="Seller menu"
          className={styles.drawer}
          onCancel={(event) => {
            event.preventDefault();
            closeMenu(true);
          }}
        >
          <div className={styles.drawerContent}>
            <button
              type="button"
              aria-label="Close seller menu"
              onClick={() => closeMenu(true)}
              className={`${styles.iconButton} ${styles.drawerClose}`}
            >
              <X size={20} aria-hidden="true" />
            </button>
            {content}
          </div>
        </dialog>
      )}
    </>
  );
}
