"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [["/journey", "Get work done"], ["/dashboard", "Ask a question"], ["/login", "Sign in"]] as const;

export default function NavLinks() {
  const here = usePathname();
  return LINKS.map(([href, name]) => <Link key={href} href={href} className={`site-nav-link ${href === "/login" ? "is-extra" : ""}`} aria-current={here === href ? "page" : undefined}>{name}</Link>);
}
