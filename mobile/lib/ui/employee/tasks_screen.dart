import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/constants/app_colors.dart';
import '../../core/utils/formatters.dart';
import '../../core/utils/toast_util.dart';
import '../../data/models/task_model.dart';
import '../../providers/task_provider.dart';
import '../widgets/custom_button.dart';
import '../widgets/empty_state.dart';
import '../widgets/error_banner.dart';
import '../widgets/status_badge.dart';

class TasksScreen extends StatefulWidget {
  const TasksScreen({super.key});

  @override
  State<TasksScreen> createState() => _TasksScreenState();
}

class _TasksScreenState extends State<TasksScreen> {
  final _titleController = TextEditingController();
  final _descController = TextEditingController();
  String? _submittingTaskId;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<TaskProvider>().fetchTasks();
    });
  }

  @override
  void dispose() {
    _titleController.dispose();
    _descController.dispose();
    super.dispose();
  }

  void _showCreateTaskDialog() {
    _titleController.clear();
    _descController.clear();
    String priority = 'medium';
    bool isCreating = false;
    String? inlineError;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => Padding(
          padding: EdgeInsets.only(
            bottom: MediaQuery.of(ctx).viewInsets.bottom + 16,
            left: 16,
            right: 16,
            top: 20,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'Create New Task',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 16),
              TextField(
                controller: _titleController,
                decoration: const InputDecoration(
                  labelText: 'Task Title *',
                  hintText: 'e.g. Prepare Client Presentation',
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _descController,
                maxLines: 3,
                decoration: const InputDecoration(
                  labelText: 'Description',
                  hintText: 'Add instructions, requirements...',
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  const Text('Priority:', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                  const SizedBox(width: 12),
                  DropdownButton<String>(
                    value: priority,
                    items: const [
                      DropdownMenuItem(value: 'low', child: Text('Low')),
                      DropdownMenuItem(value: 'medium', child: Text('Medium')),
                      DropdownMenuItem(value: 'high', child: Text('High')),
                      DropdownMenuItem(value: 'urgent', child: Text('Urgent')),
                    ],
                    onChanged: (val) {
                      if (val != null) setSheetState(() => priority = val);
                    },
                  ),
                ],
              ),
              const SizedBox(height: 12),
              if (inlineError != null) ...[
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: AppColors.dangerBg,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Text(
                    inlineError!,
                    style: const TextStyle(color: AppColors.danger, fontSize: 12, fontWeight: FontWeight.w500),
                  ),
                ),
                const SizedBox(height: 12),
              ],
              const SizedBox(height: 8),
              CustomButton(
                text: 'Create Task',
                isLoading: isCreating,
                onPressed: () async {
                  final title = _titleController.text.trim();
                  if (title.isEmpty) {
                    setSheetState(() => inlineError = 'Please enter a task title');
                    return;
                  }

                  setSheetState(() {
                    isCreating = true;
                    inlineError = null;
                  });
                  final taskProvider = context.read<TaskProvider>();
                  final ok = await taskProvider.createTask({
                    'title': title,
                    'description': _descController.text.trim(),
                    'priority': priority,
                    'status': 'created',
                  });

                  if (ok && mounted) {
                    _titleController.clear();
                    _descController.clear();
                    if (ctx.mounted) {
                      Navigator.pop(ctx);
                    }
                    ToastUtil.showSuccess(null, 'Task created successfully!');
                  } else if (ctx.mounted) {
                    setSheetState(() {
                      isCreating = false;
                      inlineError = taskProvider.errorMessage ?? 'Failed to create task. Please check server.';
                    });
                  }
                },
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final taskProvider = context.watch<TaskProvider>();
    final tasks = taskProvider.tasks;

    return Scaffold(
      backgroundColor: AppColors.backgroundLight,
      appBar: AppBar(
        title: const Text('Tasks & Assignments'),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () => context.read<TaskProvider>().fetchTasks(),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton(
        onPressed: _showCreateTaskDialog,
        child: const Icon(Icons.add_rounded),
      ),
      body: Column(
        children: [
          if (taskProvider.errorMessage != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
              child: ErrorBanner(
                endpoint: '/employees/tasks',
                message: taskProvider.errorMessage!,
                onRetry: () => context.read<TaskProvider>().fetchTasks(),
              ),
            ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () => context.read<TaskProvider>().fetchTasks(),
              color: AppColors.primary,
              child: taskProvider.isLoading && tasks.isEmpty
                  ? const Center(child: CircularProgressIndicator())
                  : tasks.isEmpty
                      ? EmptyState(
                          icon: Icons.task_alt_rounded,
                          title: 'No Tasks Assigned',
                          message: 'You have no pending tasks. Tap "+" to create one.',
                          actionText: 'Create Task',
                          onAction: _showCreateTaskDialog,
                        )
                      : ListView.separated(
                          padding: const EdgeInsets.all(16),
                          itemCount: tasks.length,
                          separatorBuilder: (context, index) => const SizedBox(height: 12),
                          itemBuilder: (context, index) {
                            final task = tasks[index];
                            return _buildTaskCard(context, task);
                          },
                        ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildTaskCard(BuildContext context, TaskModel task) {
    Color priorityColor;
    switch (task.priority.toLowerCase()) {
      case 'urgent':
        priorityColor = AppColors.danger;
        break;
      case 'high':
        priorityColor = AppColors.warning;
        break;
      case 'medium':
        priorityColor = AppColors.info;
        break;
      default:
        priorityColor = AppColors.textSecondary;
    }

    return Card(
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: AppColors.borderLight),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Text(
                    task.title,
                    style: TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.bold,
                      decoration: task.isCompleted ? TextDecoration.lineThrough : null,
                      color: task.isCompleted ? AppColors.textMuted : AppColors.textPrimary,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                StatusBadge(status: task.status),
              ],
            ),
            if (task.description.isNotEmpty) ...[
              const SizedBox(height: 6),
              Text(
                task.description,
                style: const TextStyle(fontSize: 13, color: AppColors.textSecondary),
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
              ),
            ],
            const SizedBox(height: 12),
            const Divider(),
            const SizedBox(height: 8),

            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: priorityColor.withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: Text(
                        task.priority.toUpperCase(),
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.bold,
                          color: priorityColor,
                        ),
                      ),
                    ),
                    if (task.dueDate != null) ...[
                      const SizedBox(width: 10),
                      Icon(Icons.calendar_today_rounded, size: 13, color: AppColors.textMuted),
                      const SizedBox(width: 4),
                      Text(
                        Formatters.formatDate(task.dueDate),
                        style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
                      ),
                    ],
                  ],
                ),
                if (!task.isCompleted)
                  Builder(
                    builder: (btnContext) {
                      final isSubmittingThis = _submittingTaskId == task.id;
                      return TextButton.icon(
                        style: TextButton.styleFrom(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          visualDensity: VisualDensity.compact,
                        ),
                        icon: isSubmittingThis
                            ? const SizedBox(
                                width: 14,
                                height: 14,
                                child: CircularProgressIndicator(strokeWidth: 2),
                              )
                            : const Icon(Icons.send_rounded, size: 14),
                        label: Text(
                          isSubmittingThis ? 'Submitting...' : 'Submit',
                          style: const TextStyle(fontSize: 12),
                        ),
                        onPressed: isSubmittingThis
                            ? null
                            : () async {
                                setState(() => _submittingTaskId = task.id);
                                final taskProvider = context.read<TaskProvider>();
                                final ok = await taskProvider.submitTask(task.id);
                                if (mounted) {
                                  setState(() => _submittingTaskId = null);
                                  if (ok) {
                                    ToastUtil.showSuccess(null, 'Submitted for approval!');
                                  } else {
                                    ToastUtil.showError(
                                      null,
                                      taskProvider.errorMessage ?? 'Failed to submit task. Please check server.',
                                    );
                                  }
                                }
                              },
                      );
                    },
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
