import { DropdownMenu as M } from 'radix-ui';
import { cn } from '../../lib/utils.js';

export const DropdownMenu = M.Root;
export const DropdownMenuTrigger = M.Trigger;

export function DropdownMenuContent({ className, sideOffset = 6, align = 'end', ...props }) {
  return (
    <M.Portal>
      <M.Content sideOffset={sideOffset} align={align} collisionPadding={12}
        className={cn('anim-fade z-50 min-w-52 max-w-[calc(100vw-24px)] overflow-hidden rounded-lg border bg-popover p-1 text-popover-foreground shadow-md', className)} {...props} />
    </M.Portal>
  );
}
export function DropdownMenuItem({ className, variant, ...props }) {
  return (
    <M.Item
      className={cn(
        'relative flex cursor-default select-none items-center gap-2.5 rounded-md px-2.5 py-2.5 text-sm outline-none data-[disabled]:pointer-events-none data-[highlighted]:bg-accent data-[disabled]:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground',
        variant === 'destructive' && 'text-destructive [&_svg]:!text-destructive data-[highlighted]:bg-destructive/10',
        className,
      )}
      {...props}
    />
  );
}
export function DropdownMenuSeparator({ className, ...props }) {
  return <M.Separator className={cn('-mx-1 my-1 h-px bg-border', className)} {...props} />;
}
