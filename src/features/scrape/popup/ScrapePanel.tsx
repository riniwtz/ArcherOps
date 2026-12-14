import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { DatabaseArrowDown, RefreshCw, Upload } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { parseAcademicSessionId, readAcademicSessions } from '../scrape.parser';
import {
  academicSessionsStorage, coursesInputStorage, scrapeConcurrencyStorage, scrapeJobStorage, selectedSessionStorage,
} from '../scrape.storage';
import {
  DEFAULT_CONCURRENCY, isScrapeJobActive, isValidConcurrency, MAX_CONCURRENCY,
  type AcademicSessionType, type ScrapeJob, type ScrapeMessage, type StartScrapeRequest, type StartScrapeResponse,
} from '../scrape.types';
import { ScrapeLogsTab } from './ScrapeActivity';
import { ScrapeJobStatus } from './ScrapeJobStatus';
import { ScrapeResultsTab } from './ScrapeResultsTab';

type ScrapeAction = Extract<ScrapeMessage, { type: 'START_SCRAPE' | 'CANCEL_SCRAPE' | 'REFRESH_SCRAPE_CACHE' }>;

export function ScrapePanel() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState('extraction');
  const [courses, setCourses] = useState<string | null>(null);
  const [concurrency, setConcurrency] = useState<string | null>(null);
  const [preferredSession, setPreferredSession] = useState<string | null>(null);
  const [academicSessions, setAcademicSessions] = useState<AcademicSessionType[] | null>(null);
  const [job, setJob] = useState<ScrapeJob | null | undefined>(undefined);
  const [pendingAction, setPendingAction] = useState<ScrapeAction['type'] | null>(null);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmation, setConfirmation] = useState<{ request: StartScrapeRequest; count: number } | null>(null);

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

    void academicSessionsStorage.getValue().catch(() => []).then((value) => {
      if (active && !receivedSessionUpdate) setAcademicSessions(readAcademicSessions(value));
    });
    void browser.runtime.sendMessage({ type: 'GET_SCRAPE_JOB' } satisfies ScrapeMessage)
      .then((response: { job: ScrapeJob | null } | { error: string }) => {
        if ('error' in response) throw new Error(response.error);
        if (active && !receivedJobUpdate) setJob(response.job);
      })
      .catch(() => {
        if (!active || receivedJobUpdate) return;
        setJob(null);
        setActionError('Could not load the extraction status. Reopen the popup to try again.');
      });
    void coursesInputStorage.getValue().catch(() => '').then((value) => {
      if (active) setCourses(value);
    });
    void selectedSessionStorage.getValue().catch(() => '').then((value) => {
      if (active) setPreferredSession(String(parseAcademicSessionId(value) ?? ''));
    });
    void scrapeConcurrencyStorage.getValue().catch(() => DEFAULT_CONCURRENCY).then((value) => {
      if (active) setConcurrency(String(isValidConcurrency(value) ? value : DEFAULT_CONCURRENCY));
    });

    return () => {
      active = false;
      unwatchSessions();
      unwatchJob();
    };
  }, []);

  const selectedSession = academicSessions?.find((session) => String(session.ACADEMIC_SESSION_ID) === preferredSession)
    ?? academicSessions?.find((session) => session.IS_CURRENT_SESSION);
  const selectedAcademicSession = selectedSession ? String(selectedSession.ACADEMIC_SESSION_ID) : '';
  const isExtracting = isScrapeJobActive(job);
  const isRefreshing = pendingAction === 'REFRESH_SCRAPE_CACHE';
  const controlsDisabled = job === undefined || isExtracting || pendingAction !== null;
  const concurrencyValid = concurrency !== null && isValidConcurrency(Number(concurrency));
  const canStart = !controlsDisabled && courses !== null && !!academicSessions?.length
    && preferredSession !== null && concurrency !== null;
  const feedback = actionError || notice || (academicSessions?.length === 0 ? 'Open or refresh ArchersHub while signed in to load academic sessions.' : '');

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
    if (isValidConcurrency(Number(value))) void scrapeConcurrencyStorage.setValue(Number(value)).catch(console.error);
  }

  async function handleImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setActionError('');

    try {
      const data: unknown = JSON.parse(await file.text());
      if (!Array.isArray(data) || !data.every((item) => typeof item === 'string')) throw new Error('Invalid course list format');
      updateCourses(data.join('\n'));
    } catch {
      setActionError('Could not import courses. Choose a JSON file containing an array of course code strings.');
    } finally {
      event.target.value = '';
    }
  }

  async function runAction(message: ScrapeAction, failureMessage: string) {
    setPendingAction(message.type);
    setActionError('');
    setNotice('');
    try {
      const response: StartScrapeResponse = await browser.runtime.sendMessage(message);
      if ('error' in response) {
        setActionError(response.error);
      } else if ('previouslyExtracted' in response && message.type === 'START_SCRAPE') {
        setConfirmation({ request: message, count: response.previouslyExtracted });
      } else if (message.type === 'REFRESH_SCRAPE_CACHE') {
        setNotice('Lists refreshed. Other terms will refresh when you extract from them.');
      }
    } catch {
      setActionError(failureMessage);
    } finally {
      setPendingAction(null);
    }
  }

  function submitExtraction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (controlsDisabled) return;

    const form = new FormData(event.currentTarget);
    void runAction({
      type: 'START_SCRAPE',
      courses: String(form.get('courses') ?? ''),
      selectedAcademicSession: String(form.get('academicSession') ?? ''),
      concurrency: Number(form.get('concurrency')),
    }, 'Could not start extraction. Try again.');
  }

  return (
    <Tabs value={tab} onValueChange={setTab} className="min-h-0 min-w-0 flex-1 gap-3">
      <TabsList aria-label="Scrape views" className="grid w-full shrink-0 grid-cols-3">
        <TabsTrigger value="extraction">Extraction</TabsTrigger>
        <TabsTrigger value="logs">Logs</TabsTrigger>
        <TabsTrigger value="results">Results</TabsTrigger>
      </TabsList>

      <TabsContent value="extraction" className="min-h-0 overflow-y-auto [scrollbar-gutter:stable]">
        <Card className="gap-4 p-4">
          <ScrapeJobStatus
            job={job}
            cancelPending={pendingAction === 'CANCEL_SCRAPE'}
            onCancel={() => job && void runAction({ type: 'CANCEL_SCRAPE', id: job.id }, 'Could not cancel the extraction. Try again.')}
          />

          <form className="flex flex-col gap-3" onSubmit={submitExtraction}>
            <FieldGroup className="gap-3">
              <div className="grid items-start gap-3 min-[560px]:grid-cols-[minmax(0,1fr)_11rem]">
                <Field className="gap-1.5 [&_[data-slot=native-select-wrapper]]:w-full">
                  <FieldLabel htmlFor="academic-session">Academic session</FieldLabel>
                  <NativeSelect
                    id="academic-session"
                    name="academicSession"
                    required
                    value={selectedAcademicSession}
                    onChange={(event) => changeAcademicSession(event.target.value)}
                    disabled={!academicSessions?.length || preferredSession === null || controlsDisabled}
                  >
                    <NativeSelectOption value="" disabled>{academicSessions === null ? 'Loading sessions…' : 'Select academic session'}</NativeSelectOption>
                    {academicSessions?.map((session) => (
                      <NativeSelectOption key={session.ACADEMIC_SESSION_ID} value={session.ACADEMIC_SESSION_ID}>
                        {session.ACADEMIC_SESSION_NAME}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Field>
                <Field className="gap-1.5" data-invalid={concurrency !== null && !concurrencyValid ? true : undefined}>
                  <FieldLabel htmlFor="scrape-concurrency">Concurrent requests</FieldLabel>
                  <Input
                    id="scrape-concurrency" name="concurrency" type="number" min={1} max={MAX_CONCURRENCY} step={1} inputMode="numeric" required
                    aria-describedby="scrape-concurrency-help" aria-invalid={concurrency !== null && !concurrencyValid}
                    value={concurrency ?? ''} disabled={concurrency === null || controlsDisabled}
                    onChange={(event) => changeConcurrency(event.target.value)}
                  />
                  <FieldDescription id="scrape-concurrency-help" className="text-xs">1–{MAX_CONCURRENCY} at a time</FieldDescription>
                </Field>
              </div>

              <Field className="gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel htmlFor="course-codes">Course codes</FieldLabel>
                  <span className="text-xs text-muted-foreground">One per line</span>
                </div>
                <Textarea
                  id="course-codes" name="courses" required placeholder={'CSARCH2\nSTADVDB\nSTSWENG'}
                  className="h-28 field-sizing-fixed resize-none overflow-y-auto font-mono text-xs"
                  spellCheck={false} value={courses ?? ''} disabled={courses === null || controlsDisabled}
                  onChange={(event) => updateCourses(event.target.value)}
                />
                <input ref={fileInputRef} type="file" accept=".json" className="hidden" onChange={handleImport} />
              </Field>
            </FieldGroup>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" disabled={!canStart}>
                {pendingAction === 'START_SCRAPE' && !isExtracting
                  ? <Spinner data-icon="inline-start" aria-hidden="true" />
                  : <DatabaseArrowDown data-icon="inline-start" aria-hidden="true" />}
                Extract Courses
              </Button>
              <Button type="button" variant="outline" disabled={courses === null || controlsDisabled} onClick={() => fileInputRef.current?.click()}>
                <Upload data-icon="inline-start" aria-hidden="true" />
                Import JSON
              </Button>
              <Button
                type="button" variant="outline" disabled={controlsDisabled}
                onClick={() => void runAction({ type: 'REFRESH_SCRAPE_CACHE', selectedAcademicSession }, 'Could not refresh the lists. Try again.')}
              >
                {isRefreshing ? <Spinner data-icon="inline-start" aria-hidden="true" /> : <RefreshCw data-icon="inline-start" aria-hidden="true" />}
                Invalidate Cache
              </Button>
            </div>
            <div className="h-8 min-w-0 overflow-y-auto text-xs">
              {actionError ? <p className="text-destructive" role="alert">{actionError}</p>
                : <p className="text-muted-foreground" role="status">{feedback}</p>}
            </div>
          </form>
        </Card>
      </TabsContent>

      <TabsContent value="logs" className="min-h-0 overflow-y-auto [scrollbar-gutter:stable]">
        <ScrapeLogsTab job={job} />
      </TabsContent>
      <TabsContent value="results" className="flex min-h-0 flex-col overflow-hidden">
        <ScrapeResultsTab revision={job?.hasResult ? job.id : undefined} />
      </TabsContent>

      <AlertDialog open={confirmation !== null} onOpenChange={(open) => { if (!open) setConfirmation(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Extract these courses again?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmation && `You've already extracted ${confirmation.count} of the selected courses for this academic session. Extract again to save a new result.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              if (confirmation) void runAction({ ...confirmation.request, confirmed: true }, 'Could not start extraction. Try again.');
            }}>Extract again</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Tabs>
  );
}
