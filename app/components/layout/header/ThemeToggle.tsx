import { useLingui } from "@lingui/react/macro";
import { Moon, Sun } from "lucide-react";
import { Button } from "~/components/ui/button";

/** Flips the .dark class on <html> and remembers the choice; root.tsx applies it before first paint. */
export function ThemeToggle() {
  const { t } = useLingui();

  function toggle() {
    // Components fade their colors (transition-colors), the page does not: with no pause, the switch looks half done.
    const pause = document.head.appendChild(document.createElement("style"));
    pause.textContent = "*,*::before,*::after{transition:none!important}";
    const dark = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem("theme", dark ? "dark" : "light");
    } catch {
      // Storage blocked: the choice lasts until the page reloads.
    }
    getComputedStyle(document.body).backgroundColor; // flush styles while transitions are off
    requestAnimationFrame(() => pause.remove());
  }

  // Both icons render; CSS shows the one for the current theme, so the server HTML needs no theme state.
  return (
    <Button variant="ghost" size="sm" aria-label={t`Toggle dark mode`} onClick={toggle}>
      <Sun aria-hidden="true" className="hidden dark:block" />
      <Moon aria-hidden="true" className="dark:hidden" />
    </Button>
  );
}
