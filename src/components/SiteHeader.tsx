import Link from "next/link";
import { navigation, site } from "@/config/site";
import styles from "./site-header.module.css";

export function SiteHeader() {
  return (
    <header className={styles.header}>
      <Link href="/monitor" className={styles.brand}>{site.name}</Link>
      {navigation.length > 1 && (
        <nav aria-label="주 메뉴">
          {navigation.map((n) => <Link key={n.href} href={n.href}>{n.label}</Link>)}
        </nav>
      )}
    </header>
  );
}
