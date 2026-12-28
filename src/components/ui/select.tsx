import { Children, isValidElement, useEffect, useRef, useState, type ReactNode } from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "../../lib/utils";

const empty = "__flenoq_empty__";
type Option = { value: string; children: ReactNode };
type Props = {
  children: ReactNode; value?: string; defaultValue?: string; name?: string; required?: boolean;
  onValueChange?: (value: string) => void; className?: string; disabled?: boolean; id?: string;
};
export function Select({ children, value, defaultValue, name, required, onValueChange, className, disabled, id }: Props) {
  const options = Children.toArray(children).flatMap(child =>
    isValidElement<Option>(child) ? [{ value: String(child.props.value), label: child.props.children }] : []);
  const initial = defaultValue ?? options[0]?.value ?? "";
  const [internal, setInternal] = useState(initial);
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = value ?? internal;
  useEffect(() => {
    const form = trigger.current?.closest("form");
    const reset = () => setInternal(initial);
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [initial]);
  const placeholder = options.find(o => o.value === "")?.label;
  return <>
    <SelectPrimitive.Root value={selected === "" ? empty : selected} disabled={disabled}
      onValueChange={v => { const next = v === empty ? "" : v; setInternal(next); onValueChange?.(next); }}>
      <SelectPrimitive.Trigger ref={trigger} id={id} aria-required={required}
        className={cn("ui-select-trigger", className)}>
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon><ChevronDown size={16} /></SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content position="popper" sideOffset={4} className="ui-select-content">
          <SelectPrimitive.ScrollUpButton className="ui-select-scroll"><ChevronUp size={16} /></SelectPrimitive.ScrollUpButton>
          <SelectPrimitive.Viewport className="ui-select-viewport">
            {options.map(o => <SelectPrimitive.Item key={o.value || empty} value={o.value || empty} className="ui-select-item">
              <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
              <SelectPrimitive.ItemIndicator className="ui-select-check"><Check size={15} /></SelectPrimitive.ItemIndicator>
            </SelectPrimitive.Item>)}
          </SelectPrimitive.Viewport>
          <SelectPrimitive.ScrollDownButton className="ui-select-scroll"><ChevronDown size={16} /></SelectPrimitive.ScrollDownButton>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
    {name && <input type="hidden" name={name} value={selected} disabled={disabled} />}
  </>;
}
