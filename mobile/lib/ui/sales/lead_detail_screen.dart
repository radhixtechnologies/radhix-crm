import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../core/constants/app_colors.dart';
import '../../core/utils/formatters.dart';
import '../../core/utils/toast_util.dart';
import '../../data/models/lead_model.dart';
import '../../providers/sales_provider.dart';
import '../widgets/custom_button.dart';
import '../widgets/status_badge.dart';

class LeadDetailScreen extends StatefulWidget {
  final LeadModel lead;
  final bool openFollowUpSheet;

  const LeadDetailScreen({
    super.key,
    required this.lead,
    this.openFollowUpSheet = false,
  });

  @override
  State<LeadDetailScreen> createState() => _LeadDetailScreenState();
}

class _LeadDetailScreenState extends State<LeadDetailScreen> {
  late LeadModel _lead;
  List<Map<String, dynamic>> _followUps = [];
  bool _isLoadingFollowUps = false;
  bool _isUpdatingStatus = false;

  final List<String> _statuses = ['new', 'contacted', 'qualified', 'converted', 'lost'];

  @override
  void initState() {
    super.initState();
    _lead = widget.lead;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _refreshLeadDetails();
      if (widget.openFollowUpSheet) {
        _showScheduleFollowUpSheet();
      }
    });
  }

  Future<void> _refreshLeadDetails() async {
    if (!mounted) return;
    setState(() => _isLoadingFollowUps = true);
    final sales = context.read<SalesProvider>();
    try {
      final results = await Future.wait([
        sales.getLeadById(_lead.id),
        sales.fetchLeadFollowUps(_lead.id),
      ]);
      if (!mounted) return;
      final freshLead = results[0] as LeadModel?;
      final freshFollowUps = results[1] as List<Map<String, dynamic>>;
      setState(() {
        if (freshLead != null) _lead = freshLead;
        _followUps = freshFollowUps;
      });
    } finally {
      if (mounted) {
        setState(() => _isLoadingFollowUps = false);
      }
    }
  }

  void _callPhone(String phone) async {
    if (phone.isEmpty) return;
    final uri = Uri.parse('tel:$phone');
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri);
    }
  }

  void _sendEmail(String email) async {
    if (email.isEmpty) return;
    final uri = Uri.parse('mailto:$email');
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri);
    }
  }

  void _changeStatus(String newStatus) async {
    if (_isUpdatingStatus) return;
    setState(() => _isUpdatingStatus = true);

    final sales = context.read<SalesProvider>();
    final ok = await sales.updateStatus(_lead.id, newStatus);
    if (mounted) {
      setState(() => _isUpdatingStatus = false);
      if (ok) {
        setState(() {
          _lead = _lead.copyWith(status: newStatus);
        });
        ToastUtil.showSuccess(context, 'Status updated to $newStatus');
      } else {
        ToastUtil.showError(
          context,
          sales.errorMessage ?? 'Failed to update status. Please check connection.',
        );
      }
    }
  }

  void _showAddNoteDialog() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (_) => _AddNoteBottomSheet(
        leadId: _lead.id,
        hasPendingFollowUp: _followUps.any(
          (f) => f['status'] == 'pending' || f['status'] == 'overdue',
        ),
        onSaved: (updatedLead) {
          if (!mounted) return;
          setState(() => _lead = updatedLead);
          _refreshLeadDetails();
          ToastUtil.showSuccess(null, 'Remark saved successfully!');
        },
      ),
    );
  }

  void _showScheduleFollowUpSheet() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (_) => _ScheduleFollowUpSheet(
        lead: _lead,
        onScheduled: () {
          if (!mounted) return;
          _refreshLeadDetails();
          ToastUtil.showSuccess(null, 'Follow-up scheduled!');
        },
      ),
    );
  }

  void _showCompleteFollowUpDialog(Map<String, dynamic> followUp) {
    final followUpId = (followUp['_id'] ?? followUp['id'] ?? '').toString();
    if (followUpId.isEmpty) return;

    showDialog(
      context: context,
      builder: (_) => _CompleteFollowUpDialog(
        followUpId: followUpId,
        followUpTitle: (followUp['title'] ?? 'Follow-up').toString(),
        leadId: _lead.id,
        onCompleted: () {
          if (!mounted) return;
          _refreshLeadDetails();
          ToastUtil.showSuccess(null, 'Follow-up marked complete!');
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final reversedNotes = _lead.notes.reversed.toList();

    return Scaffold(
      backgroundColor: AppColors.backgroundLight,
      appBar: AppBar(
        title: const Text('Lead Details'),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: _refreshLeadDetails,
          ),
          PopupMenuButton<String>(
            tooltip: 'Change Status',
            icon: const Icon(Icons.swap_horiz_rounded),
            onSelected: _changeStatus,
            itemBuilder: (ctx) => _statuses.map((s) {
              return PopupMenuItem(
                value: s,
                child: Row(
                  children: [
                    StatusBadge(status: s),
                  ],
                ),
              );
            }).toList(),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _refreshLeadDetails,
        color: AppColors.primary,
        child: SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Top Profile Card
              Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: AppColors.borderLight),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        CircleAvatar(
                          radius: 28,
                          backgroundColor: AppColors.primary.withValues(alpha: 0.12),
                          child: Text(
                            _lead.name.isNotEmpty ? _lead.name[0].toUpperCase() : 'L',
                            style: const TextStyle(
                              fontSize: 24,
                              fontWeight: FontWeight.bold,
                              color: AppColors.primary,
                            ),
                          ),
                        ),
                        const SizedBox(width: 16),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                _lead.name,
                                style: const TextStyle(
                                  fontSize: 18,
                                  fontWeight: FontWeight.bold,
                                  color: AppColors.textPrimary,
                                ),
                              ),
                              if (_lead.company.isNotEmpty) ...[
                                const SizedBox(height: 2),
                                Text(
                                  _lead.company,
                                  style: const TextStyle(
                                    fontSize: 14,
                                    color: AppColors.textSecondary,
                                  ),
                                ),
                              ],
                              const SizedBox(height: 6),
                              Row(
                                children: [
                                  StatusBadge(status: _lead.status),
                                  if (_lead.leadTemperature.isNotEmpty) ...[
                                    const SizedBox(width: 6),
                                    StatusBadge(
                                      status: _lead.leadTemperature,
                                      fontSize: 10,
                                    ),
                                  ],
                                ],
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 20),
                    const Divider(),
                    const SizedBox(height: 12),

                    // Call, Email & Schedule Follow-up Actions
                    Row(
                      children: [
                        Expanded(
                          child: OutlinedButton.icon(
                            onPressed: _lead.phone.isNotEmpty ? () => _callPhone(_lead.phone) : null,
                            icon: const Icon(Icons.phone_rounded, size: 17),
                            label: const Text('Call'),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: OutlinedButton.icon(
                            onPressed: _lead.email.isNotEmpty ? () => _sendEmail(_lead.email) : null,
                            icon: const Icon(Icons.email_rounded, size: 17),
                            label: const Text('Email'),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: ElevatedButton.icon(
                            style: ElevatedButton.styleFrom(
                              backgroundColor: AppColors.primary,
                              foregroundColor: Colors.white,
                              elevation: 0,
                            ),
                            onPressed: _showScheduleFollowUpSheet,
                            icon: const Icon(Icons.event_repeat_rounded, size: 17),
                            label: const Text('Follow-up'),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // Lead Information Card
              Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: AppColors.borderLight),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Lead Information',
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.bold,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 16),
                    _buildInfoRow(Icons.phone_outlined, 'Phone', _lead.phone.isNotEmpty ? _lead.phone : 'Not provided'),
                    _buildInfoRow(Icons.email_outlined, 'Email', _lead.email.isNotEmpty ? _lead.email : 'Not provided'),
                    _buildInfoRow(Icons.currency_rupee_rounded, 'Estimated Value', Formatters.formatCurrency(_lead.value, _lead.currency)),
                    _buildInfoRow(Icons.source_outlined, 'Source', _lead.source.toUpperCase()),
                    if (_lead.assignedToName != null)
                      _buildInfoRow(Icons.person_outline_rounded, 'Assigned Rep', _lead.assignedToName!),
                    if (_lead.followUpDate != null)
                      _buildInfoRow(
                        Icons.event_available_rounded,
                        'Next Follow-up',
                        '${Formatters.formatDate(_lead.followUpDate)}${_lead.followUpTime.isNotEmpty ? ' • ${_lead.followUpTime}' : ''}${_lead.isFollowUpOverdue ? ' (Overdue)' : ''}',
                      ),
                    if (_lead.createdAt != null)
                      _buildInfoRow(Icons.calendar_today_outlined, 'Created Date', Formatters.formatDate(_lead.createdAt)),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // Follow-ups Section
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text(
                    'Follow-ups & Schedule',
                    style: TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.bold,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  TextButton.icon(
                    onPressed: _showScheduleFollowUpSheet,
                    icon: const Icon(Icons.add_alarm_rounded, size: 18),
                    label: const Text('Schedule'),
                  ),
                ],
              ),
              const SizedBox(height: 8),

              if (_isLoadingFollowUps && _followUps.isEmpty)
                const Padding(
                  padding: EdgeInsets.all(16),
                  child: Center(child: CircularProgressIndicator()),
                )
              else if (_followUps.isEmpty)
                Container(
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: AppColors.borderLight),
                  ),
                  child: const Center(
                    child: Text(
                      'No follow-up tasks scheduled. Tap "Schedule" to set a call or meeting reminder.',
                      textAlign: TextAlign.center,
                      style: TextStyle(fontSize: 13, color: AppColors.textSecondary),
                    ),
                  ),
                )
              else
                ListView.separated(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  itemCount: _followUps.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 8),
                  itemBuilder: (context, index) => _buildFollowUpCard(_followUps[index]),
                ),
              const SizedBox(height: 16),

              // Notes Section
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text(
                    'Notes & Activity',
                    style: TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.bold,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  TextButton.icon(
                    onPressed: _showAddNoteDialog,
                    icon: const Icon(Icons.add_rounded, size: 18),
                    label: const Text('Add Note'),
                  ),
                ],
              ),
              const SizedBox(height: 8),

              if (reversedNotes.isEmpty)
                Container(
                  padding: const EdgeInsets.all(24),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: AppColors.borderLight),
                  ),
                  child: const Center(
                    child: Text(
                      'No notes yet. Tap "Add Note" to log a conversation.',
                      style: TextStyle(fontSize: 13, color: AppColors.textSecondary),
                    ),
                  ),
                )
              else
                ListView.separated(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  itemCount: reversedNotes.length,
                  separatorBuilder: (context, index) => const SizedBox(height: 8),
                  itemBuilder: (context, index) {
                    final note = reversedNotes[index];
                    return Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: AppColors.borderLight),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(
                                note.addedBy ?? 'System',
                                style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13),
                              ),
                              if (note.addedAt != null)
                                Text(
                                  Formatters.formatDateTime(note.addedAt),
                                  style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
                                ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Text(
                            note.content,
                            style: const TextStyle(fontSize: 13, color: AppColors.textPrimary),
                          ),
                        ],
                      ),
                    );
                  },
                ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildFollowUpCard(Map<String, dynamic> item) {
    final status = (item['status'] ?? 'pending').toString();
    final isActionable = status == 'pending' || status == 'overdue';
    final title = (item['title'] ?? 'Follow-up').toString();
    final typeOfFollowUp = (item['typeOfFollowUp'] ?? 'call').toString();
    final scheduledDate = item['scheduledDate'];
    final scheduledTime = (item['scheduledTime'] ?? '').toString();
    final description = (item['description'] ?? '').toString();
    final outcome = (item['outcome'] ?? '').toString();

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: status == 'overdue'
              ? AppColors.danger.withValues(alpha: 0.4)
              : AppColors.borderLight,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  title,
                  style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
                ),
              ),
              const SizedBox(width: 8),
              StatusBadge(status: status),
            ],
          ),
          const SizedBox(height: 6),
          Row(
            children: [
              const Icon(Icons.event_rounded, size: 14, color: AppColors.textSecondary),
              const SizedBox(width: 4),
              Text(
                '${Formatters.formatDate(scheduledDate)}${scheduledTime.isNotEmpty ? ' • $scheduledTime' : ''} • ${typeOfFollowUp.toUpperCase()}',
                style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
              ),
            ],
          ),
          if (description.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(
              description,
              style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
            ),
          ],
          if (outcome.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(
              'Outcome: $outcome',
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: AppColors.success),
            ),
          ],
          if (isActionable) ...[
            const SizedBox(height: 10),
            Align(
              alignment: Alignment.centerRight,
              child: OutlinedButton.icon(
                style: OutlinedButton.styleFrom(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                  visualDensity: VisualDensity.compact,
                ),
                icon: const Icon(Icons.check_circle_outline_rounded, size: 16),
                label: const Text('Mark Done / Next', style: TextStyle(fontSize: 12)),
                onPressed: () => _showCompleteFollowUpDialog(item),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildInfoRow(IconData icon, String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 18, color: AppColors.textSecondary),
          const SizedBox(width: 12),
          SizedBox(
            width: 110,
            child: Text(
              label,
              style: const TextStyle(fontSize: 13, color: AppColors.textSecondary),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: const TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: AppColors.textPrimary,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _AddNoteBottomSheet extends StatefulWidget {
  final String leadId;
  final bool hasPendingFollowUp;
  final Function(LeadModel updatedLead) onSaved;

  const _AddNoteBottomSheet({
    required this.leadId,
    required this.hasPendingFollowUp,
    required this.onSaved,
  });

  @override
  State<_AddNoteBottomSheet> createState() => _AddNoteBottomSheetState();
}

class _AddNoteBottomSheetState extends State<_AddNoteBottomSheet> {
  final _noteController = TextEditingController();
  DateTime? _nextDate;
  TimeOfDay? _nextTime;
  bool _completePrevious = false;
  bool _isSaving = false;
  String? _error;

  @override
  void dispose() {
    _noteController.dispose();
    super.dispose();
  }

  void _submit() async {
    if (_isSaving) return;
    final content = _noteController.text.trim();
    if (content.isEmpty) {
      setState(() => _error = 'Please enter a remark or discussion note.');
      return;
    }

    setState(() {
      _isSaving = true;
      _error = null;
    });

    final sales = context.read<SalesProvider>();
    final timeStr = _nextTime != null
        ? '${_nextTime!.hour.toString().padLeft(2, '0')}:${_nextTime!.minute.toString().padLeft(2, '0')}'
        : null;

    final updated = await sales.addLeadNote(
      widget.leadId,
      content,
      remarkType: _nextDate != null ? 'followup' : 'remark',
      nextFollowUpDate: _nextDate,
      nextFollowUpTime: timeStr,
      completePreviousPending: _completePrevious,
    );

    if (!mounted) return;
    setState(() => _isSaving = false);

    if (updated != null) {
      Navigator.pop(context);
      widget.onSaved(updated);
    } else {
      setState(() {
        _error = sales.errorMessage ?? 'Failed to add note. Please check connection.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(
        bottom: MediaQuery.of(context).viewInsets.bottom + 16,
        left: 16,
        right: 16,
        top: 20,
      ),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Add Lead Remark / Follow-up',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _noteController,
              maxLines: 3,
              decoration: const InputDecoration(
                hintText: 'Enter call summary, discussion notes, next steps...',
              ),
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () async {
                      final now = DateTime.now();
                      final picked = await showDatePicker(
                        context: context,
                        initialDate: _nextDate ?? now.add(const Duration(days: 1)),
                        firstDate: DateTime(now.year, now.month, now.day),
                        lastDate: now.add(const Duration(days: 365)),
                      );
                      if (picked != null && mounted) {
                        setState(() => _nextDate = picked);
                      }
                    },
                    icon: const Icon(Icons.event_rounded, size: 16),
                    label: Text(
                      _nextDate != null ? Formatters.formatDate(_nextDate) : 'Next Follow-up Date',
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: _nextDate == null
                        ? null
                        : () async {
                            final picked = await showTimePicker(
                              context: context,
                              initialTime: _nextTime ?? const TimeOfDay(hour: 11, minute: 0),
                            );
                            if (picked != null && mounted) {
                              setState(() => _nextTime = picked);
                            }
                          },
                    icon: const Icon(Icons.schedule_rounded, size: 16),
                    label: Text(
                      _nextTime != null
                          ? '${_nextTime!.hour.toString().padLeft(2, '0')}:${_nextTime!.minute.toString().padLeft(2, '0')}'
                          : 'Time',
                    ),
                  ),
                ),
              ],
            ),
            if (widget.hasPendingFollowUp) ...[
              const SizedBox(height: 4),
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                value: _completePrevious,
                title: const Text(
                  'Mark previous pending follow-up complete',
                  style: TextStyle(fontSize: 13),
                ),
                onChanged: (val) => setState(() => _completePrevious = val ?? false),
              ),
            ],
            if (_error != null) ...[
              const SizedBox(height: 8),
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: AppColors.dangerBg,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Text(
                  _error!,
                  style: const TextStyle(color: AppColors.danger, fontSize: 12),
                ),
              ),
            ],
            const SizedBox(height: 14),
            CustomButton(
              text: 'Save Note',
              isLoading: _isSaving,
              onPressed: _submit,
            ),
          ],
        ),
      ),
    );
  }
}

class _ScheduleFollowUpSheet extends StatefulWidget {
  final LeadModel lead;
  final VoidCallback onScheduled;

  const _ScheduleFollowUpSheet({
    required this.lead,
    required this.onScheduled,
  });

  @override
  State<_ScheduleFollowUpSheet> createState() => _ScheduleFollowUpSheetState();
}

class _ScheduleFollowUpSheetState extends State<_ScheduleFollowUpSheet> {
  late final TextEditingController _titleController;
  final _descController = TextEditingController();
  DateTime _scheduledDate = DateTime.now().add(const Duration(days: 1));
  TimeOfDay _scheduledTime = const TimeOfDay(hour: 11, minute: 0);
  String _followUpType = 'call';
  bool _isSaving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _titleController = TextEditingController(text: 'Follow-up: ${widget.lead.name}');
    if (widget.lead.followUpDate != null && !widget.lead.isFollowUpOverdue) {
      _scheduledDate = widget.lead.followUpDate!.toLocal();
    }
  }

  @override
  void dispose() {
    _titleController.dispose();
    _descController.dispose();
    super.dispose();
  }

  void _submit() async {
    if (_isSaving) return;
    final title = _titleController.text.trim();
    if (title.isEmpty) {
      setState(() => _error = 'Please enter a follow-up title.');
      return;
    }

    setState(() {
      _isSaving = true;
      _error = null;
    });

    final timeStr =
        '${_scheduledTime.hour.toString().padLeft(2, '0')}:${_scheduledTime.minute.toString().padLeft(2, '0')}';

    final sales = context.read<SalesProvider>();
    final ok = await sales.scheduleLeadFollowUp(
      leadId: widget.lead.id,
      title: title,
      scheduledDate: _scheduledDate,
      scheduledTime: timeStr,
      typeOfFollowUp: _followUpType,
      description: _descController.text.trim(),
    );

    if (!mounted) return;
    setState(() => _isSaving = false);

    if (ok) {
      Navigator.pop(context);
      widget.onScheduled();
    } else {
      setState(() {
        _error = sales.errorMessage ?? 'Failed to schedule follow-up.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(
        bottom: MediaQuery.of(context).viewInsets.bottom + 16,
        left: 16,
        right: 16,
        top: 20,
      ),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Schedule Follow-up',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _titleController,
              decoration: const InputDecoration(labelText: 'Title *'),
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              initialValue: _followUpType,
              decoration: const InputDecoration(labelText: 'Follow-up Type'),
              items: const [
                DropdownMenuItem(value: 'call', child: Text('Phone Call')),
                DropdownMenuItem(value: 'meeting', child: Text('Meeting')),
                DropdownMenuItem(value: 'email', child: Text('Email')),
                DropdownMenuItem(value: 'task', child: Text('Task')),
                DropdownMenuItem(value: 'other', child: Text('Other')),
              ],
              onChanged: (val) {
                if (val != null) setState(() => _followUpType = val);
              },
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () async {
                      final now = DateTime.now();
                      final picked = await showDatePicker(
                        context: context,
                        initialDate: _scheduledDate,
                        firstDate: DateTime(now.year, now.month, now.day),
                        lastDate: now.add(const Duration(days: 365)),
                      );
                      if (picked != null && mounted) {
                        setState(() => _scheduledDate = picked);
                      }
                    },
                    icon: const Icon(Icons.event_rounded, size: 16),
                    label: Text(Formatters.formatDate(_scheduledDate)),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () async {
                      final picked = await showTimePicker(
                        context: context,
                        initialTime: _scheduledTime,
                      );
                      if (picked != null && mounted) {
                        setState(() => _scheduledTime = picked);
                      }
                    },
                    icon: const Icon(Icons.schedule_rounded, size: 16),
                    label: Text(
                      '${_scheduledTime.hour.toString().padLeft(2, '0')}:${_scheduledTime.minute.toString().padLeft(2, '0')}',
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _descController,
              maxLines: 2,
              decoration: const InputDecoration(
                labelText: 'Agenda / Notes',
                hintText: 'Optional discussion points...',
              ),
            ),
            if (_error != null) ...[
              const SizedBox(height: 10),
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: AppColors.dangerBg,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Text(
                  _error!,
                  style: const TextStyle(color: AppColors.danger, fontSize: 12),
                ),
              ),
            ],
            const SizedBox(height: 16),
            CustomButton(
              text: 'Schedule Follow-up',
              isLoading: _isSaving,
              onPressed: _submit,
            ),
          ],
        ),
      ),
    );
  }
}

class _CompleteFollowUpDialog extends StatefulWidget {
  final String followUpId;
  final String followUpTitle;
  final String leadId;
  final VoidCallback onCompleted;

  const _CompleteFollowUpDialog({
    required this.followUpId,
    required this.followUpTitle,
    required this.leadId,
    required this.onCompleted,
  });

  @override
  State<_CompleteFollowUpDialog> createState() => _CompleteFollowUpDialogState();
}

class _CompleteFollowUpDialogState extends State<_CompleteFollowUpDialog> {
  final _outcomeController = TextEditingController();
  DateTime? _nextDate;
  TimeOfDay? _nextTime;
  bool _isSaving = false;
  String? _error;

  @override
  void dispose() {
    _outcomeController.dispose();
    super.dispose();
  }

  void _submit() async {
    if (_isSaving) return;
    setState(() {
      _isSaving = true;
      _error = null;
    });

    final timeStr = _nextTime != null
        ? '${_nextTime!.hour.toString().padLeft(2, '0')}:${_nextTime!.minute.toString().padLeft(2, '0')}'
        : '';

    final sales = context.read<SalesProvider>();
    final ok = await sales.completeLeadFollowUp(
      widget.followUpId,
      widget.leadId,
      outcome: _outcomeController.text.trim(),
      nextFollowUp: _nextDate,
      nextFollowUpTime: timeStr,
    );

    if (!mounted) return;
    setState(() => _isSaving = false);

    if (ok) {
      Navigator.pop(context);
      widget.onCompleted();
    } else {
      setState(() {
        _error = sales.errorMessage ?? 'Failed to complete follow-up.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
      title: const Text('Complete Follow-up', style: TextStyle(fontSize: 17, fontWeight: FontWeight.bold)),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              widget.followUpTitle,
              style: const TextStyle(fontSize: 13, color: AppColors.textSecondary, fontWeight: FontWeight.w500),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _outcomeController,
              maxLines: 2,
              decoration: const InputDecoration(
                labelText: 'Outcome / Remark',
                hintText: 'e.g. Client requested proposal on Monday',
              ),
            ),
            const SizedBox(height: 12),
            OutlinedButton.icon(
              onPressed: () async {
                final now = DateTime.now();
                final picked = await showDatePicker(
                  context: context,
                  initialDate: _nextDate ?? now.add(const Duration(days: 2)),
                  firstDate: DateTime(now.year, now.month, now.day),
                  lastDate: now.add(const Duration(days: 365)),
                );
                if (picked != null && mounted) {
                  setState(() => _nextDate = picked);
                }
              },
              icon: const Icon(Icons.event_repeat_rounded, size: 16),
              label: Text(
                _nextDate != null ? 'Next: ${Formatters.formatDate(_nextDate)}' : 'Schedule Next Follow-up (Optional)',
                overflow: TextOverflow.ellipsis,
              ),
            ),
            if (_nextDate != null) ...[
              const SizedBox(height: 8),
              OutlinedButton.icon(
                onPressed: () async {
                  final picked = await showTimePicker(
                    context: context,
                    initialTime: _nextTime ?? const TimeOfDay(hour: 11, minute: 0),
                  );
                  if (picked != null && mounted) {
                    setState(() => _nextTime = picked);
                  }
                },
                icon: const Icon(Icons.schedule_rounded, size: 16),
                label: Text(
                  _nextTime != null
                      ? 'Time: ${_nextTime!.hour.toString().padLeft(2, '0')}:${_nextTime!.minute.toString().padLeft(2, '0')}'
                      : 'Pick Next Time',
                ),
              ),
            ],
            if (_error != null) ...[
              const SizedBox(height: 10),
              Text(_error!, style: const TextStyle(color: AppColors.danger, fontSize: 12)),
            ],
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: _isSaving ? null : () => Navigator.pop(context),
          child: const Text('Cancel'),
        ),
        ElevatedButton(
          onPressed: _isSaving ? null : _submit,
          child: Text(_isSaving ? 'Saving...' : 'Complete'),
        ),
      ],
    );
  }
}
