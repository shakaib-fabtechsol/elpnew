import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * SADEED's one way of taking files: whatever is pressed opens the computer's
 * own file picker at once, and files dragged onto it are taken the same way.
 * There is never a window in between that asks for a second click.
 *
 *   accept    the kinds of file allowed (".pdf,.jpg,.jpeg,.png")
 *   multiple  several files at once, where several make sense
 *   onFiles   called with the files chosen or dropped, as an array
 *   children  what is drawn - a card, a button, a drop zone. As a function
 *             it is given { dragging }, to show a file being dropped.
 *   as        the element it is drawn as ("button" by default; "div" when
 *             what it holds has buttons of its own)
 *
 * The ref's open() opens the picker from elsewhere (an "Upload" button in the
 * heading that should behave like the cards).
 */
const FileDrop = forwardRef(function FileDrop(
  { accept, multiple = false, onFiles, disabled = false, as = "button", className, draggingClassName, children, label, ...rest },
  ref
) {
  const input = useRef(null);
  const [dragging, setDragging] = useState(false);
  const open = () => !disabled && input.current?.click();
  useImperativeHandle(ref, () => ({ open }));

  const take = (list) => {
    const files = [...(list || [])];
    if (files.length && !disabled) onFiles(multiple ? files : files.slice(0, 1));
  };

  const Element = as;
  const pressable =
    as === "button"
      ? { type: "button", onClick: open, disabled, "aria-label": label }
      : {
          role: "button",
          tabIndex: disabled ? -1 : 0,
          "aria-label": label,
          "aria-disabled": disabled || undefined,
          // A click on a button inside does its own thing; anywhere else opens the picker.
          onClick: (e) => {
            if (!e.target.closest("button, a, input, select, textarea")) open();
          },
          onKeyDown: (e) => {
            if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
              e.preventDefault();
              open();
            }
          },
        };

  return (
    <Element
      {...rest}
      {...pressable}
      onDragOver={(e) => {
        if (disabled) return;
        e.preventDefault();
        e.stopPropagation();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setDragging(false);
        take(e.dataTransfer.files);
      }}
      className={cn(className, dragging && (draggingClassName || "border-blue-600 bg-blue-50 ring-2 ring-blue-600/30"))}
    >
      {typeof children === "function" ? children({ dragging }) : children}
      <input
        ref={input}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const files = e.target.files;
          take(files);
          e.target.value = "";
        }}
        // The picker's own click must not reach the card and open it twice.
        onClick={(e) => e.stopPropagation()}
      />
    </Element>
  );
});

export default FileDrop;
