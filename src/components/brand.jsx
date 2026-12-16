import { useEffect, useState } from 'react';
import { Sun, Moon, Monitor, Check } from 'lucide-react';
import { cn } from '../lib/utils.js';
import { getTheme, setTheme, watchSystemTheme } from '../lib/theme.js';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from './ui/dropdown-menu.jsx';

/** The Eleventh Studio mark on a white round tile, so it reads on dark backgrounds too. */
export function Logo({ className, alt = '' }) {
  return (
    <span className={cn('inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-white p-[2px] ring-1 ring-black/5 dark:ring-white/10', className)}>
      <img src="logo.png" alt={alt} className="size-full object-contain" width="64" height="64" />
    </span>
  );
}

const CHOICES = [['light', 'Light', Sun], ['dark', 'Dark', Moon], ['system', 'Same as device', Monitor]];

export function useTheme() {
  const [theme, set] = useState(getTheme());
  const [, bump] = useState(0);
  useEffect(() => watchSystemTheme(() => bump((n) => n + 1)), []);
  return [theme, (t) => { setTheme(t); set(t); }];
}

export function ThemeToggle({ theme, onChange, className }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label="Theme" title="Theme"
        className={cn('flex size-10 items-center justify-center rounded-md hover:bg-accent focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60', className)}>
        <Sun className="size-[18px] dark:hidden" />
        <Moon className="hidden size-[18px] dark:block" />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {CHOICES.map(([v, label, Icon]) => (
          <DropdownMenuItem key={v} onSelect={() => onChange(v)}>
            <Icon />{label}{theme === v && <Check className="ml-auto" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
