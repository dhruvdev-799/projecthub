import { User } from 'types';

import { rankBy, SortAccessor, toTimestamp } from './sortItems';

/** Highest role first when sorted ascending. */
export const ROLE_ORDER = ['admin', 'project manager', 'member'] as const;

/** Lowest priority first when sorted ascending. */
export const PRIORITY_ORDER = ['low', 'medium', 'high'] as const;

type Member = Pick<
  User<unknown>,
  'firstName' | 'lastName' | 'position' | 'role' | 'createdAt'
>;

export type MemberSortKey = 'name' | 'position' | 'role' | 'memberSince';

const roleRank = rankBy(ROLE_ORDER);

/** Shared accessors for the organisation member tables. */
export const memberSortAccessors: Record<
  MemberSortKey,
  SortAccessor<Member>
> = {
  name: (member) => `${member.firstName} ${member.lastName}`,
  position: (member) => member.position,
  role: (member) => roleRank(member.role),
  memberSince: (member) => toTimestamp(member.createdAt),
};

/** Case-insensitive search over member name and position. */
export const filterMembers = <T extends Member>(
  members: T[],
  query: string
) => {
  const normalized = query.trim().toLowerCase();
  if (normalized === '') return members;
  return members.filter((member) =>
    [`${member.firstName} ${member.lastName}`, member.position ?? '']
      .join(' ')
      .toLowerCase()
      .includes(normalized)
  );
};
