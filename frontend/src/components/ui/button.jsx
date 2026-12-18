import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        // Primary: the navy of the main header (--fill-navy), on every button.
        default:
          "bg-primary text-primary-foreground shadow hover:bg-primary/90",
        // Kept as a name for existing callers: the very same primary button.
        navy: "bg-primary text-primary-foreground shadow hover:bg-primary/90",
        destructive:
          "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90",
        outline:
          "border border-primary/60 bg-background font-semibold text-(--fill-navy) shadow-sm hover:bg-secondary",
        secondary:
          "bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        // The way out of a form: white, a hairline edge, and the same navy
        // text as everything else. It is not a second primary action.
        cancel:
          "border border-field-border bg-card font-semibold text-(--fill-navy) hover:bg-menu-hover",
        // Adding, wherever it is offered: white, a 1px navy edge, navy text.
        // A list is for reading what is already there; adding to it is one
        // thing it offers, so it is outlined rather than filled.
        add:
          "border border-primary bg-card font-semibold text-(--fill-navy) shadow-none hover:bg-menu-hover",
        link: "text-(--fill-navy) hover:opacity-80",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-10 rounded-md px-8",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

const Button = React.forwardRef(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
