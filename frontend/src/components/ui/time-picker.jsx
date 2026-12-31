import * as React from "react";
import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { ScrollArea } from "./scroll-area";

const TimePicker = React.forwardRef(
  ({ value, onChange, minHour = 0, maxHour = 23, className, placeholder = "Select time" }, ref) => {
    const [open, setOpen] = React.useState(false);

    const hours = [];
    for (let h = minHour; h <= maxHour; h++) {
      hours.push(h.toString().padStart(2, "0"));
    }

    const minutes = [];
    for (let m = 0; m < 60; m += 10) {
      minutes.push(m.toString().padStart(2, "0"));
    }

    const selectedHour = value?.split(":")[0] || "";
    const selectedMinute = value?.split(":")[1] || "";

    const formatDisplayTime = (timeValue) => {
      if (!timeValue) return "";
      const [h, m] = timeValue.split(":");
      const hour = parseInt(h, 10);
      const period = hour >= 12 ? "PM" : "AM";
      const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
      return `${displayHour}:${m} ${period}`;
    };

    const handleHourSelect = (hour) => {
      const newMinute = selectedMinute || "00";
      onChange?.(`${hour}:${newMinute}`);
    };

    const handleMinuteSelect = (minute) => {
      const newHour = selectedHour || minHour.toString().padStart(2, "0");
      onChange?.(`${newHour}:${minute}`);
      setOpen(false);
    };

    const getHourLabel = (hour) => {
      const h = parseInt(hour, 10);
      const period = h >= 12 ? "PM" : "AM";
      const displayHour = h === 0 ? 12 : h > 12 ? h - 12 : h;
      return `${displayHour} ${period}`;
    };

    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            ref={ref}
            type="button"
            className={cn(
              "flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-50",
              !value && "text-muted-foreground",
              className
            )}
          >
            <span>{value ? formatDisplayTime(value) : placeholder}</span>
            <Clock className="h-4 w-4 opacity-50" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <div className="flex">
            <ScrollArea className="h-60 w-24 border-r">
              <div className="p-2">
                <div className="text-xs font-medium text-muted-foreground mb-2 px-2">Hour</div>
                {hours.map((hour) => (
                  <button
                    key={hour}
                    type="button"
                    onClick={() => handleHourSelect(hour)}
                    className={cn(
                      "w-full rounded-sm px-2 py-1.5 text-sm text-left hover:bg-accent hover:text-accent-foreground",
                      selectedHour === hour && "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground"
                    )}
                  >
                    {getHourLabel(hour)}
                  </button>
                ))}
              </div>
            </ScrollArea>
            <ScrollArea className="h-60 w-20">
              <div className="p-2">
                <div className="text-xs font-medium text-muted-foreground mb-2 px-2">Min</div>
                {minutes.map((minute) => (
                  <button
                    key={minute}
                    type="button"
                    onClick={() => handleMinuteSelect(minute)}
                    className={cn(
                      "w-full rounded-sm px-2 py-1.5 text-sm text-left hover:bg-accent hover:text-accent-foreground",
                      selectedMinute === minute && "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground"
                    )}
                  >
                    {minute}
                  </button>
                ))}
              </div>
            </ScrollArea>
          </div>
        </PopoverContent>
      </Popover>
    );
  }
);

TimePicker.displayName = "TimePicker";

export { TimePicker };
