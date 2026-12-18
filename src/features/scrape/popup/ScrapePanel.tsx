import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import type { Browser } from "wxt/browser";
import {
  ClipboardList,
  DatabaseArrowDown,
  Download,
  FolderOpen,
  LogIn,
  RefreshCw,
  RotateCcw,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ControlTip } from "@/components/ui/control-tip";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ARCHERSHUB_SESSION_COOKIE } from "@/lib/auth-check";
import { downloadCourseCodes } from "../scrape.export";
import {
  isCourseCode,
  parseAcademicSessionId,
  parseCourseCodes,
  readAcademicSessions,
} from "../scrape.parser";
import {
  academicSessionsStorage,
  coursesInputStorage,
  scrapeConcurrencyStorage,
  scrapeJobStorage,
  selectedSessionStorage,
} from "../scrape.storage";
import {
  DEFAULT_CONCURRENCY,
  isScrapeJobActive,
  isValidConcurrency,
  MAX_CONCURRENCY,
  type AcademicSessionType,
  type ScrapeJob,
  type ScrapeMessage,
  type StartScrapeRequest,
  type StartScrapeResponse,
} from "../scrape.types";
import { ScrapeLogsTab } from "./ScrapeActivity";
import { ScrapeJobStatus } from "./ScrapeJobStatus";
import { ScrapeResultsTab } from "./ScrapeResultsTab";
import { ConfirmAction, type Confirmation } from "./ConfirmAction";
import {
  popupPreferencesStorage,
  type PopupPreferences,
  type UpdatePopupPreferences,
} from "./scrape.preferences";

type ScrapeAction = Extract<
  ScrapeMessage,
  { type: "START_SCRAPE" | "CANCEL_SCRAPE" | "REFRESH_SCRAPE_CACHE" }
>;

export function ScrapePanel({
  initialPreferences,
}: {
  initialPreferences: PopupPreferences;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const preferencesRef = useRef(initialPreferences);
  const [preferences, setPreferences] = useState(initialPreferences);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [courses, setCourses] = useState<string | null>(null);
  const [concurrency, setConcurrency] = useState<string | null>(null);
  const [preferredSession, setPreferredSession] = useState<string | null>(null);
  const [academicSessions, setAcademicSessions] = useState<
    AcademicSessionType[] | null
  >(null);
  const [job, setJob] = useState<ScrapeJob | null | undefined>(undefined);
  const [pendingAction, setPendingAction] = useState<
    ScrapeAction["type"] | null
  >(null);
  const actionInFlight = useRef(false);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [exporting, setExporting] = useState(false);

  const savePreferences: UpdatePopupPreferences = useCallback((patch) => {
    const current = preferencesRef.current;
    const next = {
      ...current,
      ...(typeof patch === "function" ? patch(current) : patch),
    };
    preferencesRef.current = next;
    setPreferences(next);
    void popupPreferencesStorage.setValue(next).catch(console.error);
  }, []);

  useEffect(() => {
    let revision = 0;
    function checkSession() {
      const check = ++revision;
      void browser.runtime
        .sendMessage({ type: "CHECK_SESSION" } satisfies ScrapeMessage)
        .catch(() => false)
        .then((authenticated) => {
          if (revision === check) setSignedIn(authenticated === true);
        });
    }
    function handleCookieChange({ cookie }: Browser.cookies.CookieChangeInfo) {
      if (cookie.name === ARCHERSHUB_SESSION_COOKIE) checkSession();
    }
    browser.cookies.onChanged.addListener(handleCookieChange);
    window.addEventListener("focus", checkSession);
    checkSession();
    return () => {
      revision++;
      browser.cookies.onChanged.removeListener(handleCookieChange);
      window.removeEventListener("focus", checkSession);
    };
  }, []);

  useEffect(() => {
    let active = true;
    let receivedSessionUpdate = false;
    let receivedJobUpdate = false;
    const unwatchSessions = academicSessionsStorage.watch((value) => {
      receivedSessionUpdate = true;
      setAcademicSessions(readAcademicSessions(value));
    });
    const unwatchJob = scrapeJobStorage.watch((value) => {
      receivedJobUpdate = true;
      setJob(value);
    });

    void academicSessionsStorage
      .getValue()
      .catch(() => [])
      .then((value) => {
        if (active && !receivedSessionUpdate)
          setAcademicSessions(readAcademicSessions(value));
      });
    void browser.runtime
      .sendMessage({ type: "GET_SCRAPE_JOB" } satisfies ScrapeMessage)
      .then((response: { job: ScrapeJob | null } | { error: string }) => {
        if ("error" in response) throw new Error(response.error);
        if (active && !receivedJobUpdate) setJob(response.job);
      })
      .catch(() => {
        if (!active || receivedJobUpdate) return;
        setJob(null);
        setActionError(
          "Could not load the extraction status. Reopen the popup to try again.",
        );
      });
    void coursesInputStorage
      .getValue()
      .catch(() => "")
      .then((value) => {
        if (active) setCourses(value);
      });
    void selectedSessionStorage
      .getValue()
      .catch(() => "")
      .then((value) => {
        if (active)
          setPreferredSession(String(parseAcademicSessionId(value) ?? ""));
      });
    void scrapeConcurrencyStorage
      .getValue()
      .catch(() => DEFAULT_CONCURRENCY)
      .then((value) => {
        if (active)
          setConcurrency(
            String(isValidConcurrency(value) ? value : DEFAULT_CONCURRENCY),
          );
      });

    return () => {
      active = false;
      unwatchSessions();
      unwatchJob();
    };
  }, []);

  const selectedSession =
    academicSessions?.find(
      (session) => String(session.ACADEMIC_SESSION_ID) === preferredSession,
    ) ?? academicSessions?.find((session) => session.IS_CURRENT_SESSION);
  const selectedAcademicSession = selectedSession
    ? String(selectedSession.ACADEMIC_SESSION_ID)
    : "";
  const isExtracting = isScrapeJobActive(job);
  const isRefreshing = pendingAction === "REFRESH_SCRAPE_CACHE";
  const controlsDisabled =
    job === undefined || isExtracting || pendingAction !== null;
  const concurrencyValid =
    concurrency !== null && isValidConcurrency(Number(concurrency));
  const canStart =
    signedIn === true &&
    !controlsDisabled &&
    courses !== null &&
    !!academicSessions?.length &&
    preferredSession !== null &&
    concurrencyValid;
  const displayJob =
    !isExtracting && job?.id === preferences.dismissedJobId ? null : job;
  const feedback =
    notice ||
    (signedIn && academicSessions?.length === 0
      ? "Refresh course lists to load academic sessions."
      : "");
  const courseInput = useMemo(() => parseCourseCodes(courses ?? ""), [courses]);
  const canExport =
    courseInput.codes.length > 0 && !courseInput.invalid.length && !exporting;

  function updateCourses(value: string) {
    setCourses(value);
    void coursesInputStorage.setValue(value).catch(console.error);
  }

  function changeAcademicSession(value: string) {
    setPreferredSession(value);
    void selectedSessionStorage.setValue(value).catch(console.error);
  }

  function changeConcurrency(value: string) {
    setConcurrency(value);
    if (isValidConcurrency(Number(value)))
      void scrapeConcurrencyStorage
        .setValue(Number(value))
        .catch(console.error);
  }

  async function handleImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setActionError("");
    setNotice("");

    try {
      const data: unknown = JSON.parse(await file.text());
      if (
        !Array.isArray(data) ||
        !data.length ||
        !data.every((item) => typeof item === "string" && isCourseCode(item))
      ) {
        throw new Error("Invalid course list format");
      }
      const { codes } = parseCourseCodes(data.join("\n"));
      updateCourses(codes.join("\n"));
      setNotice(
        `Imported ${codes.length} ${codes.length === 1 ? "course" : "courses"}.`,
      );
    } catch {
      setActionError(
        "Choose a JSON array of seven-character course codes. Letters, digits, and internal dashes are accepted.",
      );
    }
  }

  function confirmCourseExport() {
    if (!canExport) return;
    const { codes } = courseInput;
    setNotice("");
    setActionError("");
    setConfirmation({
      title: "Export course codes as JSON?",
      description: `Download ${codes.length} ${codes.length === 1 ? "code" : "codes"} as a JSON array you can import back into ArcherOps.`,
      label: "Export JSON",
      onConfirm: () => {
        setExporting(true);
        void downloadCourseCodes(codes)
          .catch(() => {
            setActionError("Could not export the course codes. Try again.");
          })
          .finally(() => setExporting(false));
      },
    });
  }

  async function runAction(message: ScrapeAction, failureMessage: string) {
    if (actionInFlight.current) return;
    actionInFlight.current = true;
    setPendingAction(message.type);
    setActionError("");
    setNotice("");
    try {
      const response: StartScrapeResponse =
        await browser.runtime.sendMessage(message);
      if ("error" in response) {
        setActionError(response.error);
      } else if (
        "previouslyExtracted" in response &&
        message.type === "START_SCRAPE"
      ) {
        setConfirmation({
          title: "Extract these courses again?",
          description: `You already have data for ${response.previouslyExtracted} of the selected courses in this academic session. Confirm to run the extraction again.`,
          label: "Extract again",
          onConfirm: () => startExtraction({ ...message, confirmed: true }),
        });
      } else if (message.type === "REFRESH_SCRAPE_CACHE") {
        setNotice(
          "Lists refreshed. Other terms will refresh when you extract from them.",
        );
      }
    } catch {
      setActionError(failureMessage);
    } finally {
      actionInFlight.current = false;
      setPendingAction(null);
    }
  }

  function startExtraction(request: StartScrapeRequest) {
    void runAction(request, "Could not start extraction. Try again.");
  }

  function submitExtraction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canStart) return;

    const form = new FormData(event.currentTarget);
    const { codes, invalid } = parseCourseCodes(
      String(form.get("courses") ?? ""),
    );
    setNotice("");
    if (!codes.length || invalid.length) {
      setActionError(
        "Enter one seven-character course code per line. Use letters and digits with optional internal dashes.",
      );
      return;
    }
    setActionError("");
    const request: StartScrapeRequest = {
      type: "START_SCRAPE",
      courses: codes.join("\n"),
      selectedAcademicSession: String(form.get("academicSession") ?? ""),
      concurrency: Number(form.get("concurrency")),
    };
    setConfirmation({
      title: "Start this extraction?",
      description: `ArcherOps will extract ${codes.length} ${codes.length === 1 ? "course" : "courses"} from ${selectedSession?.ACADEMIC_SESSION_NAME ?? "the selected session"} with up to ${request.concurrency} requests at a time.`,
      label: "Start extraction",
      onConfirm: () => startExtraction(request),
    });
  }

  return (
    <main>
      <Tabs
        value={preferences.tab}
        onValueChange={(tab) =>
          savePreferences({ tab: tab as PopupPreferences["tab"] })
        }
        className="min-h-0 min-w-0 flex-1 gap-2.5"
      >
        {signedIn === false && (
          <div
            className="flex shrink-0 items-center gap-2 rounded-md border border-warning/35 px-3 py-1.5 text-sm text-warning"
            role="status"
          >
            <LogIn className="size-4 shrink-0" aria-hidden="true" />
            <span>You must login with ArchersHub first</span>
            <a
              href="https://archershub.dlsu.edu.ph/"
              target="_blank"
              rel="noreferrer"
              className="ml-auto shrink-0 font-medium underline underline-offset-2"
            >
              Open ArchersHub
            </a>
          </div>
        )}
        <TabsList
          aria-label="Scrape views"
          className="grid w-full shrink-0 grid-cols-3"
        >
          <TabsTrigger value="extraction">
            <DatabaseArrowDown aria-hidden="true" /> Extraction
          </TabsTrigger>
          <TabsTrigger value="logs">
            <ClipboardList aria-hidden="true" /> Logs
          </TabsTrigger>
          <TabsTrigger value="results">
            <FolderOpen aria-hidden="true" /> Results
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="extraction"
          className="flex min-h-0 flex-col overflow-hidden"
        >
          <Card className="min-h-0 flex-1 gap-3 p-3 [&>section]:shrink-0">
            <ScrapeJobStatus
              job={displayJob}
              cancelPending={pendingAction === "CANCEL_SCRAPE"}
              onCancel={() =>
                job &&
                void runAction(
                  { type: "CANCEL_SCRAPE", id: job.id },
                  "Could not cancel the extraction. Try again.",
                )
              }
            />

            <form
              className="flex min-h-0 flex-1 flex-col gap-2.5"
              onSubmit={submitExtraction}
            >
              <FieldGroup className="min-h-0 flex-1 gap-2.5 overflow-y-auto p-1">
                <div className="grid shrink-0 items-start gap-2.5 min-[480px]:grid-cols-[minmax(0,1fr)_11rem]">
                  <Field className="gap-1.5 **:data-[slot=native-select-wrapper]:w-full">
                    <ControlTip label="Choose the term to look up in ArchersHub">
                      <FieldLabel htmlFor="academic-session">
                        Academic session
                      </FieldLabel>
                    </ControlTip>
                    <NativeSelect
                      id="academic-session"
                      name="academicSession"
                      required
                      value={selectedAcademicSession}
                      onChange={(event) =>
                        changeAcademicSession(event.target.value)
                      }
                      disabled={
                        !academicSessions?.length ||
                        preferredSession === null ||
                        controlsDisabled
                      }
                    >
                      <NativeSelectOption value="" disabled>
                        {academicSessions === null
                          ? "Loading sessions…"
                          : "Select academic session"}
                      </NativeSelectOption>
                      {academicSessions?.map((session) => (
                        <NativeSelectOption
                          key={session.ACADEMIC_SESSION_ID}
                          value={session.ACADEMIC_SESSION_ID}
                        >
                          {session.ACADEMIC_SESSION_NAME}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </Field>
                  <Field
                    className="gap-1.5"
                    data-invalid={
                      concurrency !== null && !concurrencyValid
                        ? true
                        : undefined
                    }
                  >
                    <ControlTip label="The maximum number of course requests ArcherOps runs at once">
                      <FieldLabel htmlFor="scrape-concurrency">
                        Concurrent requests
                      </FieldLabel>
                    </ControlTip>
                    <Input
                      id="scrape-concurrency"
                      name="concurrency"
                      type="number"
                      min={1}
                      max={MAX_CONCURRENCY}
                      step={1}
                      inputMode="numeric"
                      required
                      aria-describedby="scrape-concurrency-help"
                      aria-invalid={concurrency !== null && !concurrencyValid}
                      value={concurrency ?? ""}
                      disabled={concurrency === null || controlsDisabled}
                      onChange={(event) =>
                        changeConcurrency(event.target.value)
                      }
                    />
                    <FieldDescription
                      id="scrape-concurrency-help"
                      className="text-xs"
                    >
                      1–{MAX_CONCURRENCY} at a time
                    </FieldDescription>
                  </Field>
                </div>

                <Field className="min-h-28 flex-1 gap-1.5">
                  <div className="flex shrink-0 items-center justify-between gap-2">
                    <FieldLabel htmlFor="course-codes">Course codes</FieldLabel>
                    <span className="text-xs text-muted-foreground">
                      One per line
                    </span>
                  </div>
                  <Textarea
                    id="course-codes"
                    name="courses"
                    required
                    placeholder="Enter one 7-character code per line. Uppercase, lowercase, and internal dashes are accepted."
                    className="min-h-22 w-full flex-1 field-sizing-fixed resize-none overflow-y-auto font-mono text-xs"
                    spellCheck={false}
                    value={courses ?? ""}
                    disabled={courses === null || controlsDisabled}
                    onChange={(event) => updateCourses(event.target.value)}
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={handleImport}
                  />
                </Field>
              </FieldGroup>

              <div className="mt-auto flex shrink-0 flex-wrap items-center gap-1.5">
                <ControlTip label="Review the selected courses before starting their extraction">
                  <Button
                    type="submit"
                    size="sm"
                    className="extract-button min-w-36 flex-1"
                    disabled={!canStart}
                  >
                    {pendingAction === "START_SCRAPE" && !isExtracting ? (
                      <Spinner data-icon="inline-start" aria-hidden="true" />
                    ) : (
                      <DatabaseArrowDown
                        data-icon="inline-start"
                        aria-hidden="true"
                      />
                    )}
                    Extract Courses
                  </Button>
                </ControlTip>
                <div
                  className="ml-auto flex shrink-0 items-center gap-1"
                  role="group"
                  aria-label="Course list and extraction status actions"
                >
                  <ControlTip label="Replace the course list with codes from a JSON file">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-label="Import JSON"
                      disabled={courses === null || controlsDisabled}
                      onClick={() =>
                        setConfirmation({
                          title: "Import course codes from JSON?",
                          description:
                            "Choose a JSON array of seven-character course codes. Codes can contain uppercase or lowercase letters, digits, and internal dashes. The imported codes replace the current list.",
                          label: "Choose JSON file",
                          onConfirm: () => fileInputRef.current?.click(),
                        })
                      }
                    >
                      <Upload data-icon="inline-start" aria-hidden="true" />
                      <span className="hidden min-[560px]:inline">Import</span>
                    </Button>
                  </ControlTip>
                  <ControlTip label="Download the entered course codes as an importable JSON file">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-label="Export as JSON"
                      disabled={!canExport}
                      onClick={confirmCourseExport}
                    >
                      <Download data-icon="inline-start" aria-hidden="true" />{" "}
                      <span className="hidden min-[560px]:inline">Export</span>
                    </Button>
                  </ControlTip>
                  <ControlTip label="Get the latest terms and course list from ArchersHub">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-label="Refresh course lists"
                      disabled={controlsDisabled || signedIn !== true}
                      onClick={() =>
                        setConfirmation({
                          title: "Refresh course lists?",
                          description:
                            "ArcherOps will fetch the latest academic sessions and the course list for the selected session from ArchersHub. Your entered course codes and saved results stay available.",
                          label: "Refresh lists",
                          onConfirm: () =>
                            void runAction(
                              {
                                type: "REFRESH_SCRAPE_CACHE",
                                selectedAcademicSession,
                              },
                              "Could not refresh the lists. Try again.",
                            ),
                        })
                      }
                    >
                      {isRefreshing ? (
                        <Spinner data-icon="inline-start" aria-hidden="true" />
                      ) : (
                        <RefreshCw
                          data-icon="inline-start"
                          aria-hidden="true"
                        />
                      )}
                      <span className="hidden min-[560px]:inline">Refresh</span>
                    </Button>
                  </ControlTip>
                  <ControlTip label="Clear the displayed extraction status and feedback">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label="Clear extraction status"
                      disabled={
                        controlsDisabled ||
                        (!displayJob && !actionError && !notice)
                      }
                      onClick={() => {
                        if (job) savePreferences({ dismissedJobId: job.id });
                        setActionError("");
                        setNotice("");
                      }}
                    >
                      <RotateCcw data-icon="inline-start" aria-hidden="true" />{" "}
                      <span className="hidden min-[560px]:inline">
                        Clear status
                      </span>
                    </Button>
                  </ControlTip>
                </div>
              </div>
              {actionError ? (
                <p className="text-xs text-destructive" role="alert">
                  {actionError}
                </p>
              ) : (
                feedback && (
                  <p className="text-xs text-muted-foreground" role="status">
                    {feedback}
                  </p>
                )
              )}
            </form>
          </Card>
        </TabsContent>

        <TabsContent
          value="logs"
          className="flex min-h-0 flex-col overflow-hidden"
        >
          <ScrapeLogsTab
            job={job}
            view={preferences.logs}
            onViewChange={(logs) => savePreferences({ logs })}
          />
        </TabsContent>
        <TabsContent
          value="results"
          className="flex min-h-0 flex-col overflow-visible"
        >
          <ScrapeResultsTab
            revision={job?.hasResult ? job.id : undefined}
            preferences={preferences}
            onUpdatePreferences={savePreferences}
          />
        </TabsContent>

        <ConfirmAction
          confirmation={confirmation}
          onClose={() => setConfirmation(null)}
        />
      </Tabs>
    </main>
  );
}
