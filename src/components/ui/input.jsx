import { cn } from '../../lib/utils.js';

export const inputClass = 'flex h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-base shadow-xs transition-[color,box-shadow] outline-none placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 md:text-sm';

export function Input({ className, type, ...props }) {
  return <input type={type} data-slot="input" className={cn(inputClass, className)} {...props} />;
}

export function Textarea({ className, ...props }) {
  return <textarea data-slot="textarea" className={cn(inputClass, 'h-auto min-h-20 resize-y leading-relaxed', className)} {...props} />;
}

export function NativeSelect({ className, children, ...props }) {
  return (
    <div className="relative w-full min-w-0">
      <select data-slot="select" className={cn(inputClass, 'appearance-none truncate pr-9', className)} {...props}>{children}</select>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
    </div>
  );
}

export function Label({ className, ...props }) {
  return <label data-slot="label" className={cn('flex items-center gap-2 text-sm font-medium leading-none select-none', className)} {...props} />;
}
