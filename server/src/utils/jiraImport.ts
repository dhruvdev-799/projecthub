import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';

dayjs.extend(customParseFormat);

/*
Jira CSV import: maps the columns of a Jira "Export CSV" file onto
ProjectHub fields, validates every row and reports errors (row is skipped)
and warnings (row is imported with an explained adjustment).
*/

export const IMPORT_TARGETS = [
  'title',
  'description',
  'type',
  'priority',
  'status',
  'assignee',
  'dueDate',
  'createdAt',
  'externalKey',
] as const;

export type ImportTarget = (typeof IMPORT_TARGETS)[number];

/** Column index in the CSV for each ProjectHub field, or null if unmapped. */
export type FieldMapping = Partial<Record<ImportTarget, number | null>>;

/** Jira status value -> ProjectHub column ID (null = not chosen yet). */
export type StatusMapping = Record<string, string | null>;

export const TARGET_LABELS: Record<ImportTarget, string> = {
  title: 'Title (Summary)',
  description: 'Description',
  type: 'Issue type',
  priority: 'Priority',
  status: 'Status (board column)',
  assignee: 'Assignee',
  dueDate: 'Due date',
  createdAt: 'Created date',
  externalKey: 'Jira issue key',
};

const HEADER_SUGGESTIONS: Record<ImportTarget, string[]> = {
  title: ['summary', 'title'],
  description: ['description'],
  type: ['issue type', 'issuetype', 'type'],
  priority: ['priority'],
  status: ['status'],
  assignee: ['assignee', 'assignee name'],
  dueDate: ['due date', 'duedate', 'due'],
  createdAt: ['created', 'created date'],
  externalKey: ['issue key', 'key'],
};

export const MAX_IMPORT_ROWS = 1000;
export const MAX_TITLE_LENGTH = 500;

const normalize = (value: string) => value.trim().toLowerCase();

/** Picks the first matching header for each ProjectHub field. */
export const suggestMapping = (headers: string[]): FieldMapping => {
  const mapping: FieldMapping = {};
  IMPORT_TARGETS.forEach((target) => {
    const index = headers.findIndex((header) =>
      HEADER_SUGGESTIONS[target].includes(normalize(header))
    );
    mapping[target] = index === -1 ? null : index;
  });
  return mapping;
};

type ValueResult<T> = { value: T; warning?: string };

export const mapPriority = (
  raw: string
): ValueResult<'low' | 'medium' | 'high'> => {
  const value = normalize(raw);
  if (['highest', 'high', 'critical', 'blocker', 'urgent'].includes(value)) {
    return { value: 'high' };
  }
  if (['medium', 'normal', 'major'].includes(value)) return { value: 'medium' };
  if (['low', 'lowest', 'minor', 'trivial'].includes(value)) {
    return { value: 'low' };
  }
  return {
    value: 'medium',
    warning: value
      ? `Priority "${raw.trim()}" is not supported; set to Medium`
      : 'No priority given; set to Medium',
  };
};

export const mapIssueType = (
  raw: string
): ValueResult<'task' | 'story' | 'bug'> => {
  const value = normalize(raw);
  if (value === 'bug' || value === 'defect') return { value: 'bug' };
  if (value === 'story' || value === 'user story') return { value: 'story' };
  if (['task', 'sub-task', 'subtask', 'sub task'].includes(value)) {
    return { value: 'task' };
  }
  if (value === 'epic' || value === 'feature' || value === 'improvement') {
    return {
      value: 'story',
      warning: `Issue type "${raw.trim()}" imported as Story`,
    };
  }
  return {
    value: 'task',
    warning: value
      ? `Issue type "${raw.trim()}" is not supported; imported as Task`
      : 'No issue type given; imported as Task',
  };
};

const DATE_FORMATS = [
  'YYYY-MM-DD',
  'YYYY-MM-DD HH:mm',
  'YYYY-MM-DD HH:mm:ss',
  'YYYY-MM-DDTHH:mm:ss',
  'DD/MMM/YY h:mm A',
  'D/MMM/YY h:mm A',
  'DD/MMM/YYYY h:mm A',
  'DD/MMM/YY',
  'D/MMM/YY',
  'DD/MMM/YYYY',
];

/** Parses Jira date formats (e.g. "15/Nov/26 3:00 PM") and ISO dates. */
export const parseJiraDate = (raw: string): Date | null => {
  const value = raw.trim();
  if (!value) return null;
  // eslint-disable-next-line no-restricted-syntax
  for (const format of DATE_FORMATS) {
    const parsed = dayjs(value, format, 'en', true);
    if (parsed.isValid()) return parsed.toDate();
  }
  if (/^\d{4}-\d{2}-\d{2}T/.test(value)) {
    const iso = new Date(value);
    if (!Number.isNaN(iso.getTime())) return iso;
  }
  return null;
};

type ColumnOption = { _id: string; name: string; isDoneColumn: boolean };

const STATUS_GROUPS: { names: string[]; done?: boolean; first?: boolean }[] = [
  {
    names: ['done', 'closed', 'resolved', 'complete', 'completed'],
    done: true,
  },
  {
    names: [
      'to do',
      'todo',
      'open',
      'backlog',
      'new',
      'selected for development',
    ],
    first: true,
  },
  { names: ['in progress', 'in development', 'doing'] },
  { names: ['in review', 'review', 'code review', 'qa', 'testing'] },
];

/**
 * Suggests a board column for each Jira status: an exact column name match,
 * then common Jira equivalents. Unknown statuses stay null so the user has
 * to choose explicitly.
 */
export const suggestStatusMapping = (
  statuses: string[],
  columns: ColumnOption[]
): StatusMapping => {
  const mapping: StatusMapping = {};
  statuses.forEach((status) => {
    const value = normalize(status);
    const exact = columns.find((column) => normalize(column.name) === value);
    if (exact) {
      mapping[status] = exact._id;
      return;
    }
    const group = STATUS_GROUPS.find((g) => g.names.includes(value));
    if (!group) {
      mapping[status] = null;
      return;
    }
    const byName = columns.find((column) =>
      group.names.includes(normalize(column.name))
    );
    if (byName) {
      mapping[status] = byName._id;
    } else if (group.done) {
      mapping[status] =
        columns.find((column) => column.isDoneColumn)?._id ?? null;
    } else if (group.first) {
      mapping[status] =
        columns.find((column) => !column.isDoneColumn)?._id ?? null;
    } else {
      mapping[status] = null;
    }
  });
  return mapping;
};

type MemberOption = { _id: string; firstName: string; lastName: string };

/** Matches a Jira assignee to a project member by full name (case-insensitive). */
export const matchAssignee = (raw: string, members: MemberOption[]) => {
  const value = normalize(raw);
  if (!value) return null;
  return (
    members.find(
      (member) => normalize(`${member.firstName} ${member.lastName}`) === value
    ) ?? null
  );
};

export type ImportOptions = {
  // Append values of unmapped columns to the description instead of dropping them
  appendUnmappedToDescription: boolean;
};

export type ValidatedRow = {
  rowNumber: number;
  data: {
    title: string;
    description: string;
    type: 'task' | 'story' | 'bug';
    priority: 'low' | 'medium' | 'high';
    columnId: string | null;
    columnName: string | null;
    assigneeId: string | null;
    assigneeName: string | null;
    dueDate: string | null;
    createdAt: string | null;
    externalKey: string | null;
  };
  errors: string[];
  warnings: string[];
};

const cell = (row: string[], index: number | null | undefined) => {
  if (index === null || index === undefined) return '';
  return (row[index] ?? '').trim();
};

/**
 * Validates every data row. Rows with errors are never imported; warnings
 * describe safe adjustments (defaults, unmatched assignees, bad dates).
 */
export const validateRows = ({
  headers,
  rows,
  mapping,
  statusMapping,
  columns,
  members,
  existingKeys,
  options,
}: {
  headers: string[];
  rows: string[][];
  mapping: FieldMapping;
  statusMapping: StatusMapping;
  columns: ColumnOption[];
  members: MemberOption[];
  existingKeys: Set<string>;
  options: ImportOptions;
}): ValidatedRow[] => {
  const mappedIndexes = new Set(
    Object.values(mapping).filter((i): i is number => typeof i === 'number')
  );
  const unmappedIndexes = headers
    .map((_, index) => index)
    .filter((index) => !mappedIndexes.has(index));
  const seenKeys = new Map<string, number>();
  const defaultColumn =
    columns.find((column) => !column.isDoneColumn) ?? columns[0];

  return rows.map((row, i) => {
    const rowNumber = i + 2; // header is row 1
    const errors: string[] = [];
    const warnings: string[] = [];

    const title = cell(row, mapping.title);
    if (!title) errors.push('Title (Summary) is empty');
    if (title.length > MAX_TITLE_LENGTH) {
      errors.push(`Title is longer than ${MAX_TITLE_LENGTH} characters`);
    }

    const type = mapIssueType(cell(row, mapping.type));
    if (type.warning && mapping.type !== null && mapping.type !== undefined) {
      warnings.push(type.warning);
    }
    const priority = mapPriority(cell(row, mapping.priority));
    if (
      priority.warning &&
      mapping.priority !== null &&
      mapping.priority !== undefined
    ) {
      warnings.push(priority.warning);
    }

    let columnId: string | null = null;
    const status = cell(row, mapping.status);
    if (mapping.status === null || mapping.status === undefined || !status) {
      columnId = defaultColumn?._id ?? null;
      if (mapping.status !== null && mapping.status !== undefined) {
        warnings.push(`No status given; placed in "${defaultColumn?.name}"`);
      }
    } else {
      columnId = statusMapping[status] ?? null;
      if (!columnId) {
        errors.push(`Status "${status}" is not mapped to a board column`);
      } else if (!columns.some((column) => column._id === columnId)) {
        errors.push(
          `Status "${status}" is mapped to a column that no longer exists`
        );
        columnId = null;
      }
    }
    const column = columns.find((c) => c._id === columnId) ?? null;

    let assigneeId: string | null = null;
    let assigneeName: string | null = null;
    const assigneeRaw = cell(row, mapping.assignee);
    if (assigneeRaw) {
      const member = matchAssignee(assigneeRaw, members);
      if (member) {
        assigneeId = member._id;
        assigneeName = `${member.firstName} ${member.lastName}`;
      } else {
        warnings.push(
          `Assignee "${assigneeRaw}" is not a project member; left unassigned`
        );
      }
    }

    let dueDate: string | null = null;
    const dueRaw = cell(row, mapping.dueDate);
    if (dueRaw) {
      const parsed = parseJiraDate(dueRaw);
      if (parsed) dueDate = parsed.toISOString();
      else warnings.push(`Due date "${dueRaw}" could not be read; left empty`);
    }

    let createdAt: string | null = null;
    const createdRaw = cell(row, mapping.createdAt);
    if (createdRaw) {
      const parsed = parseJiraDate(createdRaw);
      if (parsed && parsed.getTime() <= Date.now()) {
        createdAt = parsed.toISOString();
      } else {
        warnings.push(
          `Created date "${createdRaw}" could not be used; the import time is used instead`
        );
      }
    }

    const externalKey = cell(row, mapping.externalKey) || null;
    if (externalKey) {
      const keyLower = externalKey.toLowerCase();
      if (existingKeys.has(keyLower)) {
        errors.push(
          `${externalKey} has already been imported into this project`
        );
      } else if (seenKeys.has(keyLower)) {
        errors.push(
          `Duplicate of row ${
            seenKeys.get(keyLower) as number
          } (${externalKey})`
        );
      } else {
        seenKeys.set(keyLower, rowNumber);
      }
    }

    let description = cell(row, mapping.description);
    if (options.appendUnmappedToDescription) {
      const extra = unmappedIndexes
        .map((index) => [headers[index], cell(row, index)] as const)
        .filter(([, value]) => value)
        .map(([header, value]) => `${header}: ${value}`);
      if (extra.length > 0) {
        description = [description, '--- Imported from Jira ---', ...extra]
          .filter(Boolean)
          .join('\n');
      }
    }

    return {
      rowNumber,
      data: {
        title: title.slice(0, MAX_TITLE_LENGTH),
        description,
        type: type.value,
        priority: priority.value,
        columnId,
        columnName: column?.name ?? null,
        assigneeId,
        assigneeName,
        dueDate,
        createdAt,
        externalKey,
      },
      errors,
      warnings,
    };
  });
};

/** Explains columns that will not be imported as their own field. */
export const describeUnmapped = (
  headers: string[],
  mapping: FieldMapping,
  options: ImportOptions
) => {
  const mapped = new Set(
    Object.values(mapping).filter((i): i is number => typeof i === 'number')
  );
  return headers
    .map((name, index) => ({ name, index }))
    .filter(({ index, name }) => !mapped.has(index) && name.trim() !== '')
    .map(({ name, index }) => ({
      index,
      name,
      reason: options.appendUnmappedToDescription
        ? 'No matching ProjectHub field; values are added to the description'
        : 'No matching ProjectHub field; not imported',
    }));
};
