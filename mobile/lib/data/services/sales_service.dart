import '../../core/network/api_client.dart';
import '../models/client_model.dart';
import '../models/deal_model.dart';
import '../models/lead_model.dart';

class SalesService {
  final ApiClient _client = ApiClient();

  Future<List<LeadModel>> getLeads({
    String? status,
    String? search,
    int page = 1,
    int limit = 30,
  }) async {
    final query = <String, dynamic>{
      'page': page,
      'limit': limit,
    };
    if (status != null && status.isNotEmpty && status != 'all') {
      query['status'] = status;
    }
    if (search != null && search.isNotEmpty) {
      query['search'] = search;
    }

    final response = await _client.get('/sales/leads', queryParams: query);
    if (response is Map) {
      final list = (response['data'] ?? response['items']) as List? ?? [];
      return list
          .whereType<Map<String, dynamic>>()
          .map((j) => LeadModel.fromJson(j))
          .toList();
    }
    return [];
  }

  Future<LeadModel> getLead(String id) async {
    final response = await _client.get('/sales/leads/$id');
    if (response is Map && response['data'] != null) {
      return LeadModel.fromJson(Map<String, dynamic>.from(response['data']));
    }
    throw ApiException('Lead not found');
  }

  Future<LeadModel> createLead(Map<String, dynamic> data) async {
    final response = await _client.post('/sales/leads', body: data);
    if (response is Map && (response['data'] != null || response['success'] == true)) {
      final leadData = response['data'] ?? response;
      return LeadModel.fromJson(Map<String, dynamic>.from(leadData));
    }
    throw ApiException('Failed to create lead');
  }

  Future<LeadModel> updateLead(String id, Map<String, dynamic> data) async {
    final response = await _client.put('/sales/leads/$id', body: data);
    if (response is Map && (response['data'] != null || response['success'] == true)) {
      final leadData = response['data'] ?? response;
      return LeadModel.fromJson(Map<String, dynamic>.from(leadData));
    }
    throw ApiException('Failed to update lead');
  }

  Future<bool> updateLeadStatus(String id, String status) async {
    final response = await _client.put('/sales/leads/$id/status', body: {'status': status});
    return response is Map && response['success'] == true;
  }

  String _formatDateOnly(DateTime d) {
    final local = d.toLocal();
    final m = local.month.toString().padLeft(2, '0');
    final day = local.day.toString().padLeft(2, '0');
    return '${local.year}-$m-$day';
  }

  Future<LeadModel?> addLeadNote(
    String id,
    String content, {
    String? remarkType,
    String? outcome,
    DateTime? nextFollowUpDate,
    String? nextFollowUpTime,
    bool completePreviousPending = false,
  }) async {
    final body = <String, dynamic>{
      'content': content.trim(),
      if (remarkType != null && remarkType.isNotEmpty) 'remarkType': remarkType,
      if (outcome != null && outcome.isNotEmpty) 'outcome': outcome,
      if (nextFollowUpDate != null) 'nextFollowUpDate': _formatDateOnly(nextFollowUpDate),
      if (nextFollowUpTime != null && nextFollowUpTime.isNotEmpty) 'nextFollowUpTime': nextFollowUpTime,
      if (completePreviousPending) 'completePreviousPending': true,
    };

    final response = await _client.post('/sales/leads/$id/notes', body: body);
    if (response is Map && response['success'] == true) {
      if (response['data'] is Map) {
        return LeadModel.fromJson(Map<String, dynamic>.from(response['data']));
      }
      return await getLead(id);
    }
    throw ApiException(
      response is Map && response['message'] != null
          ? response['message'].toString()
          : 'Failed to save remark',
    );
  }

  Future<List<Map<String, dynamic>>> getFollowUps({
    String? type,
    String? relatedId,
    String? bucket,
    String? status,
    int limit = 50,
  }) async {
    final query = <String, dynamic>{'limit': limit};
    if (type != null && type.isNotEmpty) query['type'] = type;
    if (relatedId != null && relatedId.isNotEmpty) query['relatedId'] = relatedId;
    if (bucket != null && bucket.isNotEmpty) query['bucket'] = bucket;
    if (status != null && status.isNotEmpty) query['status'] = status;

    final response = await _client.get('/sales/followups', queryParams: query);
    if (response is Map) {
      final list = (response['data'] ?? response['items']) as List? ?? [];
      return list
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    }
    return [];
  }

  Future<Map<String, dynamic>> scheduleFollowUp({
    required String leadId,
    required String title,
    required DateTime scheduledDate,
    String scheduledTime = '',
    String typeOfFollowUp = 'call',
    String description = '',
  }) async {
    final response = await _client.post('/sales/followups', body: {
      'type': 'lead',
      'relatedId': leadId,
      'title': title.trim(),
      'scheduledDate': _formatDateOnly(scheduledDate),
      if (scheduledTime.isNotEmpty) 'scheduledTime': scheduledTime.trim(),
      'typeOfFollowUp': typeOfFollowUp,
      if (description.trim().isNotEmpty) 'description': description.trim(),
    });
    if (response is Map && response['success'] == true && response['data'] is Map) {
      return Map<String, dynamic>.from(response['data']);
    }
    throw ApiException(
      response is Map && response['message'] != null
          ? response['message'].toString()
          : 'Failed to schedule follow-up',
    );
  }

  Future<bool> completeFollowUp(
    String followUpId, {
    String outcome = '',
    DateTime? nextFollowUp,
    String nextFollowUpTime = '',
  }) async {
    final body = <String, dynamic>{
      'status': 'completed',
      if (outcome.trim().isNotEmpty) 'outcome': outcome.trim(),
      if (nextFollowUp != null) 'nextFollowUp': _formatDateOnly(nextFollowUp),
      if (nextFollowUpTime.trim().isNotEmpty) 'nextFollowUpTime': nextFollowUpTime.trim(),
    };
    final response = await _client.put('/sales/followups/$followUpId', body: body);
    return response is Map && response['success'] == true;
  }

  Future<List<ClientModel>> getClients({String? search}) async {
    final query = <String, dynamic>{'limit': 50};
    if (search != null && search.isNotEmpty) {
      query['search'] = search;
    }
    final response = await _client.get('/sales/clients', queryParams: query);
    if (response is Map) {
      final list = (response['data'] ?? response['items']) as List? ?? [];
      return list
          .whereType<Map<String, dynamic>>()
          .map((j) => ClientModel.fromJson(j))
          .toList();
    }
    return [];
  }

  Future<List<DealModel>> getDeals({String? stage}) async {
    final query = <String, dynamic>{'limit': 50};
    if (stage != null && stage.isNotEmpty) {
      query['stage'] = stage;
    }
    final response = await _client.get('/sales/deals', queryParams: query);
    if (response is Map) {
      final list = (response['data'] ?? response['items']) as List? ?? [];
      return list
          .whereType<Map<String, dynamic>>()
          .map((j) => DealModel.fromJson(j))
          .toList();
    }
    return [];
  }
}
