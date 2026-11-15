export interface FormValues {
  title: string;
  description: string;
  type: 'task' | 'story' | 'bug';
  // Lowercased name of the board column
  status: string;
  priority: 'low' | 'medium' | 'high';
  assignee: string | null;
  reporter: string;
  dueDate: Date | null;
}
