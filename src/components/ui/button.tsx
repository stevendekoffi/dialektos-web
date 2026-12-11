import * as React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "icon";
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "secondary", size = "md", type = "button", ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-colors disabled:pointer-events-none disabled:opacity-45",
          variant === "primary" &&
            "bg-brand text-brand-foreground shadow-sm hover:bg-brand-hover active:bg-brand",
          variant === "secondary" &&
            "border border-slate-200 bg-white text-slate-700 shadow-card hover:bg-slate-50 hover:text-slate-900",
          variant === "ghost" &&
            "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
          variant === "danger" &&
            "bg-rose-600 text-white shadow-sm hover:bg-rose-700",
          size === "sm" && "h-8 px-3 text-xs",
          size === "md" && "h-9 px-3.5 text-sm",
          size === "icon" && "h-8 w-8 p-0",
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
