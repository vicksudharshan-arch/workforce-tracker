import { useState } from "react";
import { ChevronDown, Eraser, ShieldCheck } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export function PrivacyBar({
  zeroRetention,
  onToggle,
  onErase,
}: {
  zeroRetention: boolean;
  onToggle: (value: boolean) => void;
  onErase: () => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <section className="panel p-5" aria-label="Privacy">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3">
          <Switch id="zero-retention" checked={zeroRetention} onCheckedChange={onToggle} className="mt-0.5" />
          <div className="min-w-0">
            <Label htmlFor="zero-retention" className="flex items-center gap-1.5 text-sm font-semibold">
              <ShieldCheck className="size-4 shrink-0 text-success" /> Zero-retention mode
            </Label>
            <p className="mt-1 text-sm text-muted-foreground">
              {zeroRetention
                ? "On: nothing is saved. Your data lives only in this tab and disappears when you close or refresh it."
                : "Off: your data is saved in this browser only, so it is still here when you come back."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
            How your data is handled
            <ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} />
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" size="sm">
                <Eraser className="size-4" /> Erase all data
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Erase all data?</AlertDialogTitle>
                <AlertDialogDescription>
                  This removes every employee, scenario and decision from this tab and deletes anything
                  this app saved in your browser. It cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  onClick={onErase}
                >
                  Erase everything
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      {open && (
        <ul className="mt-5 grid gap-3 border-t pt-5 text-sm text-muted-foreground sm:grid-cols-2">
          <li>
            <span className="font-medium text-foreground">Processed in your browser.</span> Files are
            read and analyzed on your device. Imports, calculations and exports never leave it.
          </li>
          <li>
            <span className="font-medium text-foreground">Never uploaded or stored on a server.</span>{" "}
            There is no account and no database behind this page.
          </li>
          <li>
            <span className="font-medium text-foreground">Erased on demand.</span> "Erase all data"
            clears this tab and anything saved in this browser.
          </li>
          <li>
            <span className="font-medium text-foreground">Smart matching (AI) is optional and off.</span>{" "}
            If you turn it on and agree, only the list of responsibility phrases is sent to an AI
            service. Names, titles, departments, salaries and organizations are never sent.
          </li>
        </ul>
      )}
    </section>
  );
}
