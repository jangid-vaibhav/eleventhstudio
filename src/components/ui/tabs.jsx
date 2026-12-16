import { Tabs as T } from 'radix-ui';
import { cn } from '../../lib/utils.js';

export const Tabs = T.Root;
export const TabsContent = T.Content;

export function TabsList({ className, ...props }) {
  return <T.List className={cn('inline-flex h-10 w-full max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-muted p-1 text-muted-foreground [scrollbar-width:none]', className)} {...props} />;
}
export function TabsTrigger({ className, ...props }) {
  return (
    <T.Trigger
      className={cn(
        'inline-flex h-full flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs [&_svg]:size-4',
        className,
      )}
      {...props}
    />
  );
}
