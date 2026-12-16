import { Checkbox as C } from 'radix-ui';
import { Check } from 'lucide-react';
import { cn } from '../../lib/utils.js';

export function Checkbox({ className, ...props }) {
  return (
    <C.Root className={cn('peer size-5 shrink-0 rounded-[5px] border border-input shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground', className)} {...props}>
      <C.Indicator className="flex items-center justify-center"><Check className="size-3.5" strokeWidth={3} /></C.Indicator>
    </C.Root>
  );
}
