import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, RefreshCw, Sparkles, X } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { matchResponsibilities } from "@/lib/smart-match.functions";
import { MAX_PHRASES, MAX_PHRASE_LENGTH } from "@/lib/smart-match.shared";
import type { MatchGroup } from "@/lib/simulation";

const FAILURES: Record<string, string> = {
  credits: "Smart matching is out of AI credits right now. Exact matching still works.",
  busy: "Smart matching is busy right now. Try again in a minute; exact matching still works.",
  unavailable: "Smart matching isn't available right now. Exact matching still works.",
};

export function SmartMatching({
  enabled,
  consent,
  groups,
  phrases,
  onEnable,
  onConsent,
  onGroups,
  onDecision,
}: {
  enabled: boolean;
  consent: boolean;
  groups: MatchGroup[];
  /** Unique responsibility phrases: the only thing that is ever sent. */
  phrases: string[];
  onEnable: (value: boolean) => void;
  onConsent: () => void;
  onGroups: (groups: string[][]) => void;
  onDecision: (id: string, status: MatchGroup["status"]) => void;
}) {
  const [consentOpen, setConsentOpen] = useState(false);
  const match = useServerFn(matchResponsibilities);
  const toSend = phrases.slice(0, MAX_PHRASES);

  const mutation = useMutation({
    mutationFn: (labels: string[]) =>
      match({ data: { phrases: labels.map((label) => label.slice(0, MAX_PHRASE_LENGTH)) } }),
  });

  const run = () => {
    if (toSend.length < 2) {
      toast.info("Add at least two different responsibilities first.");
      return;
    }
    const labels = toSend;
    mutation.mutate(labels, {
      onSuccess: (result) => {
        if (!result.ok) {
          toast.error(FAILURES[result.error] ?? FAILURES["unavailable"]);
          return;
        }
        const found = result.groups
          .map((group) => group.map((index) => labels[index]).filter((p): p is string => !!p))
          .filter((group) => group.length >= 2);
        onGroups(found);
        toast.success(
          found.length > 0
            ? `${found.length} possible ${found.length === 1 ? "match" : "matches"} found. Review them below.`
            : "No differently worded matches found.",
        );
      },
      onError: () => toast.error(FAILURES["unavailable"]),
    });
  };

  const toggle = (value: boolean) => {
    if (!value) {
      onEnable(false);
      return;
    }
    if (!consent) {
      setConsentOpen(true);
      return;
    }
    onEnable(true);
    if (groups.length === 0) run();
  };

  const pending = groups.filter((g) => g.status === "pending");

  return (
    <section className="panel p-5" aria-label="Smart matching">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <Switch id="smart-matching" checked={enabled} onCheckedChange={toggle} className="mt-0.5" />
          <div className="min-w-0">
            <Label htmlFor="smart-matching" className="flex items-center gap-1.5 text-sm font-semibold">
              <Sparkles className="size-4 shrink-0 text-accent" /> Smart matching (AI)
            </Label>
            <p className="mt-1 text-sm text-muted-foreground">
              Optional. Finds responsibilities that mean the same thing but are worded differently,
              such as "Financial reporting" and "Prepares monthly financial statements". Only the
              responsibility phrases are sent, and only after you agree.
            </p>
          </div>
        </div>
        {enabled && (
          <Button variant="outline" size="sm" onClick={run} disabled={mutation.isPending} className="shrink-0">
            <RefreshCw className={`size-4 ${mutation.isPending ? "animate-spin" : ""}`} />
            {mutation.isPending ? "Matching…" : "Run matching again"}
          </Button>
        )}
      </div>

      {enabled && mutation.isPending && groups.length === 0 && (
        <p className="mt-4 text-sm text-muted-foreground" role="status">
          Looking for responsibilities with the same meaning…
        </p>
      )}

      {enabled && groups.length > 0 && (
        <div className="mt-5 border-t pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold">Review matches</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                A match only affects your results after you accept it.
              </p>
            </div>
            {pending.length > 1 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => pending.forEach((g) => onDecision(g.id, "accepted"))}
              >
                Accept all {pending.length}
              </Button>
            )}
          </div>
          <ul className="mt-4 space-y-3">
            {groups.map((group) => (
              <li
                key={group.id}
                className="flex flex-col gap-3 rounded-md bg-muted/60 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  {group.phrases.map((phrase) => (
                    <span key={phrase} className="rounded-full bg-card px-2 py-0.5 text-xs">
                      {phrase}
                    </span>
                  ))}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {group.status !== "pending" && (
                    <Badge variant={group.status === "accepted" ? "default" : "outline"}>
                      {group.status === "accepted" ? "Accepted" : "Rejected"}
                    </Badge>
                  )}
                  <Button
                    size="sm"
                    variant={group.status === "accepted" ? "secondary" : "default"}
                    disabled={group.status === "accepted"}
                    onClick={() => onDecision(group.id, "accepted")}
                  >
                    <Check className="size-4" /> Accept
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={group.status === "rejected"}
                    onClick={() => onDecision(group.id, "rejected")}
                  >
                    <X className="size-4" /> Reject
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <AlertDialog open={consentOpen} onOpenChange={setConsentOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send responsibility phrases to AI?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-left text-sm text-muted-foreground">
                <p>
                  <span className="font-medium text-foreground">What is sent:</span> only the{" "}
                  {toSend.length} unique responsibility {toSend.length === 1 ? "phrase" : "phrases"} listed
                  below, as plain text.
                </p>
                <p>
                  <span className="font-medium text-foreground">What is never sent:</span> names, job
                  titles, departments, salaries, organization labels, or who holds which
                  responsibility.
                </p>
                <p>
                  The phrases go through this site's server, which does not log or store them, to an AI
                  model that groups phrases with the same meaning. You review every suggested match
                  before it changes anything.
                </p>
                <div
                  className="max-h-40 overflow-y-auto rounded-md border bg-muted/50 p-3 text-xs text-foreground"
                  aria-label="Phrases that will be sent"
                >
                  {toSend.length === 0 ? (
                    <p>No responsibilities yet.</p>
                  ) : (
                    <ul className="space-y-1">
                      {toSend.map((phrase) => (
                        <li key={phrase}>{phrase.slice(0, MAX_PHRASE_LENGTH)}</li>
                      ))}
                    </ul>
                  )}
                </div>
                <p className="text-xs">
                  Check the list: if a phrase itself contains a person's or client's name, edit your
                  data first.
                  {phrases.length > MAX_PHRASES ? ` Only the first ${MAX_PHRASES} phrases are sent.` : ""}
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep exact matching only</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onConsent();
                onEnable(true);
                run();
              }}
            >
              I agree, send phrases
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
