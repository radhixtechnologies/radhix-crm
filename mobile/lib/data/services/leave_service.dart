import '../../core/network/api_client.dart';
import '../models/leave_model.dart';

class LeaveService {
  final ApiClient _client = ApiClient();

  Future<List<LeaveModel>> getLeaves() async {
    try {
      final response = await _client.get('/employees/leaves');
      if (response is Map) {
        final list = (response['data'] ?? response['items']) as List? ?? [];
        return list
            .whereType<Map>()
            .map((j) => LeaveModel.fromJson(Map<String, dynamic>.from(j)))
            .toList();
      }
    } catch (_) {}
    return [];
  }

  Future<LeaveModel> applyLeave({
    required String type,
    required DateTime startDate,
    required DateTime endDate,
    required double days,
    required String reason,
    bool halfDay = false,
    String? employeeId,
  }) async {
    final body = <String, dynamic>{
      'type': type.toLowerCase(),
      'startDate': startDate.toIso8601String(),
      'endDate': endDate.toIso8601String(),
      'days': days,
      'reason': reason.trim(),
      'halfDay': halfDay,
    };
    if (employeeId != null && employeeId.isNotEmpty) {
      body['employeeId'] = employeeId;
    }

    final response = await _client.post('/employees/leaves', body: body);

    if (response is Map && (response['success'] == true || response['data'] != null)) {
      final lData = response['data'] ?? response;
      return LeaveModel.fromJson(Map<String, dynamic>.from(lData));
    }
    throw ApiException(
      response is Map && response['message'] != null
          ? response['message'].toString()
          : 'Failed to submit leave application',
    );
  }

  Future<LeaveBalanceModel> getLeaveBalance(String? employeeId) async {
    final targetId = (employeeId != null && employeeId.isNotEmpty) ? employeeId : 'me';
    try {
      final response = await _client.get('/employees/leave-balance/$targetId');
      if (response is Map) {
        return LeaveBalanceModel.fromJson(Map<String, dynamic>.from(response));
      }
    } catch (_) {}
    return LeaveBalanceModel();
  }
}
