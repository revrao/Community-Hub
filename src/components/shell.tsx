"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./ui";
import { HeaderSearch } from "./header-search";
import { AccountMenu } from "./account-menu";
import { SessionProvider } from "./session-provider";
export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  if (path === "/demo" || path.startsWith("/demo/"))
    return (
      <>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <main id="main">{children}</main>
      </>
    );
  return (
    <SessionProvider>
      <ProductionShell>{children}</ProductionShell>
    </SessionProvider>
  );
}
function ProductionShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const links = [
    ["/", "Explore", "map"],
    ["/leaderboard", "Leaderboard", "trophy"],
    ["/profile", "Profile", "user"],
  ];
  const nav = links.map(([href, label, icon]) => (
    <Link
      key={href}
      href={href}
      className={
        (
          href === "/"
            ? path === "/" || path.startsWith("/events/")
            : path.startsWith(href)
        )
          ? "active"
          : ""
      }
      aria-current={path === href ? "page" : undefined}
    >
      <Icon name={icon} />
      <span>{label}</span>
    </Link>
  ));
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <div className="nav-inner">
          <Link className="brand" href="/">
            <span className="brand-mark" aria-hidden="true"><Icon name="pin" /></span>
            <span>Community<strong>Hub</strong></span>
          </Link>
          <nav className="desktop-nav" aria-label="Main navigation">
            {nav}
          </nav>
          <div className="nav-right">
            <HeaderSearch />
            <AccountMenu />
          </div>
        </div>
      </header>
      <main id="main" className="shell">
        {children}
      </main>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {nav}
      </nav>
    </>
  );
}
