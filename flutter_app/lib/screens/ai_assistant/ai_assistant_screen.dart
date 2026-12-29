import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:intl/intl.dart';
import '../../config/theme.dart';
import '../../models/chat_message.dart';
import '../../services/api_service.dart';
import '../../utils/validators.dart';
import '../../widgets/brand_widgets.dart';

class AiAssistantScreen extends StatefulWidget {
  final VoidCallback? onFindLawyers;

  const AiAssistantScreen({super.key, this.onFindLawyers});

  @override
  State<AiAssistantScreen> createState() => _AiAssistantScreenState();
}

class _AiAssistantScreenState extends State<AiAssistantScreen> {
  final ApiService _api = ApiService();
  final TextEditingController _promptCtrl = TextEditingController();
  final ScrollController _scrollCtrl = ScrollController();

  List<RagConversation> _conversations = [];
  List<RagChatMessage> _messages = [];
  String? _activeConversationId;
  String _activeTitle = 'New Legal Inquiry';
  bool _loadingHistory = false;
  bool _sending = false;
  String? _errorBanner;

  static const List<Map<String, String>> _quickPrompts = [
    {
      'label': 'Tenancy & Eviction',
      'prompt':
          'What are my legal rights if my landlord refuses to return my security deposit or threatens unlawful eviction under Sindh/Punjab Rent laws?',
    },
    {
      'label': 'Cheque Bounce (§ 489-F)',
      'prompt':
          'Someone gave me a dishonored cheque. What is the legal procedure to file an FIR under Section 489-F PPC?',
    },
    {
      'label': 'Khula & Family Court',
      'prompt':
          'Explain the step-by-step procedure for filing Khula and child maintenance under the Family Courts Act 1964.',
    },
    {
      'label': 'Cybercrime (PECA)',
      'prompt':
          'How do I file a complaint with FIA Cyber Crime Wing under PECA 2016 for online harassment or financial fraud?',
    },
    {
      'label': 'Consumer Rights',
      'prompt':
          'How can I file a claim in the Consumer Court in Pakistan for a defective product or poor service?',
    },
  ];

  @override
  void initState() {
    super.initState();
    _loadConversations();
  }

  @override
  void dispose() {
    _promptCtrl.dispose();
    _scrollCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadConversations() async {
    setState(() => _loadingHistory = true);
    final items = await _api.fetchRagConversations();
    if (mounted) {
      setState(() {
        _conversations = items;
        _loadingHistory = false;
      });
    }
  }

  Future<void> _openConversation(RagConversation conv) async {
    setState(() {
      _activeConversationId = conv.id;
      _activeTitle = conv.title;
      _loadingHistory = true;
      _errorBanner = null;
    });
    final msgs = await _api.fetchRagMessages(conv.id);
    if (mounted) {
      setState(() {
        _messages = msgs;
        _loadingHistory = false;
      });
      _scrollToBottom();
    }
  }

  void _startNewChat() {
    setState(() {
      _activeConversationId = null;
      _activeTitle = 'New Legal Inquiry';
      _messages = [];
      _errorBanner = null;
    });
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollCtrl.hasClients) {
        _scrollCtrl.animateTo(
          _scrollCtrl.position.maxScrollExtent + 120,
          duration: const Duration(milliseconds: 260),
          curve: Curves.easeOut,
        );
      }
    });
  }

  Future<void> _sendMessage([String? preset]) async {
    final text = (preset ?? _promptCtrl.text).trim();
    if (text.isEmpty || _sending) return;
    if (text.length > FieldConstraints.aiPromptMax) {
      setState(() {
        _errorBanner =
            'Question is too long (maximum ${FieldConstraints.aiPromptMax} characters).';
      });
      return;
    }

    if (preset == null) _promptCtrl.clear();

    final optimisticUser = RagChatMessage(
      id: 'local_${DateTime.now().millisecondsSinceEpoch}',
      role: 'user',
      content: text,
      createdAt: DateTime.now(),
    );

    setState(() {
      _messages = [..._messages, optimisticUser];
      _sending = true;
      _errorBanner = null;
    });
    _scrollToBottom();

    final res = await _api.sendRagMessage(
      message: text,
      conversationId: _activeConversationId,
    );

    if (!mounted) return;

    if (res.ok && res.data != null) {
      final newConvId = res.data!['conversationId']?.toString();
      final newTitle = res.data!['title']?.toString();
      final rawMsg = res.data!['message'];
      final assistantMsg = rawMsg is Map<String, dynamic>
          ? RagChatMessage.fromJson(rawMsg)
          : RagChatMessage(
              id: 'ai_${DateTime.now().millisecondsSinceEpoch}',
              role: 'assistant',
              content: 'Received response.',
              createdAt: DateTime.now(),
            );

      setState(() {
        _activeConversationId = newConvId ?? _activeConversationId;
        if (newTitle != null && newTitle.isNotEmpty) _activeTitle = newTitle;
        _messages = [..._messages, assistantMsg];
        _sending = false;
      });
      _scrollToBottom();
      _loadConversations();
    } else {
      setState(() {
        _sending = false;
        _errorBanner = res.error ?? 'Unable to reach AI Legal Assistant.';
      });
    }
  }

  void _openHistorySheet() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.65,
        minChildSize: 0.4,
        maxChildSize: 0.9,
        builder: (_, scrollCtrl) => Padding(
          padding: const EdgeInsets.all(18),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  const Icon(Icons.history,
                      color: AppTheme.brandEmerald, size: 20),
                  const SizedBox(width: 8),
                  const Expanded(
                    child: Text(
                      'Saved Legal Conversations',
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w800,
                        color: AppTheme.brandNavy,
                      ),
                    ),
                  ),
                  TextButton.icon(
                    onPressed: () {
                      Navigator.pop(ctx);
                      _startNewChat();
                    },
                    icon: const Icon(Icons.add, size: 16),
                    label: const Text('New Chat'),
                  ),
                ],
              ),
              const Divider(),
              Expanded(
                child: _conversations.isEmpty
                    ? const Center(
                        child: Text(
                          'No saved conversations yet. Ask your first statutory question!',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                              fontSize: 12.5, color: AppTheme.brandSlate),
                        ),
                      )
                    : ListView.separated(
                        controller: scrollCtrl,
                        itemCount: _conversations.length,
                        separatorBuilder: (_, __) => const Divider(height: 1),
                        itemBuilder: (_, idx) {
                          final c = _conversations[idx];
                          final selected = c.id == _activeConversationId;
                          return ListTile(
                            contentPadding:
                                const EdgeInsets.symmetric(horizontal: 6),
                            leading: Icon(
                              Icons.chat_bubble_outline,
                              size: 18,
                              color: selected
                                  ? AppTheme.brandEmerald
                                  : AppTheme.brandSlate,
                            ),
                            title: Text(
                              c.title,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 13.5,
                                fontWeight: selected
                                    ? FontWeight.w800
                                    : FontWeight.w600,
                                color: AppTheme.brandNavy,
                              ),
                            ),
                            subtitle: Text(
                              DateFormat('MMM d, y • h:mm a')
                                  .format(c.updatedAt),
                              style: const TextStyle(
                                  fontSize: 11, color: AppTheme.brandSlate),
                            ),
                            trailing: IconButton(
                              icon: const Icon(Icons.delete_outline,
                                  size: 18, color: AppTheme.brandError),
                              tooltip: 'Delete conversation',
                              onPressed: () async {
                                final ok =
                                    await _api.deleteRagConversation(c.id);
                                if (ok && mounted) {
                                  if (_activeConversationId == c.id) {
                                    _startNewChat();
                                  }
                                  setState(() {
                                    _conversations
                                        .removeWhere((x) => x.id == c.id);
                                  });
                                  if (ctx.mounted) Navigator.pop(ctx);
                                }
                              },
                            ),
                            onTap: () {
                              Navigator.pop(ctx);
                              _openConversation(c);
                            },
                          );
                        },
                      ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final hPad = ResponsivePageContainer.horizontalPaddingForWidth(
      MediaQuery.sizeOf(context).width,
    );

    return Column(
      children: [
        // Top Sub-header Bar
        Container(
          width: double.infinity,
          color: Colors.white,
          padding: EdgeInsets.symmetric(horizontal: hPad, vertical: 10),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 920),
              child: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(8),
                    decoration: BoxDecoration(
                      color: AppTheme.brandNavy,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: const Icon(
                      Icons.auto_awesome,
                      size: 18,
                      color: AppTheme.brandEmerald,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          _activeTitle,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w800,
                            color: AppTheme.brandNavy,
                          ),
                        ),
                        const Text(
                          'Pakistan Statutory RAG • PPC, CrPC, Family & Rent Laws',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                              fontSize: 11, color: AppTheme.brandSlate),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.history,
                        size: 20, color: AppTheme.brandNavy),
                    tooltip: 'Chat History',
                    onPressed: _openHistorySheet,
                  ),
                  IconButton(
                    icon: const Icon(Icons.add_comment_outlined,
                        size: 20, color: AppTheme.brandEmerald),
                    tooltip: 'New Legal Chat',
                    onPressed: _startNewChat,
                  ),
                ],
              ),
            ),
          ),
        ),
        const Divider(),

        // Statutory Informational Disclaimer
        Container(
          width: double.infinity,
          color: AppTheme.brandMint,
          padding: EdgeInsets.symmetric(horizontal: hPad, vertical: 7),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 920),
              child: const Row(
                children: [
                  Icon(Icons.info_outline,
                      size: 14, color: AppTheme.brandEmerald),
                  SizedBox(width: 7),
                  Expanded(
                    child: Text(
                      'Informational Pakistani statutory guidance only — not formal legal representation. Consult a verified Bar Council advocate for court proceedings.',
                      style: TextStyle(
                        fontSize: 11,
                        color: AppTheme.brandNavy,
                        height: 1.3,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),

        if (_errorBanner != null)
          Container(
            width: double.infinity,
            color: AppTheme.brandErrorBg,
            padding: EdgeInsets.symmetric(horizontal: hPad, vertical: 8),
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 920),
                child: Row(
                  children: [
                    const Icon(Icons.error_outline,
                        size: 16, color: AppTheme.brandError),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        _errorBanner!,
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppTheme.brandError,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                    IconButton(
                      icon: const Icon(Icons.close,
                          size: 16, color: AppTheme.brandError),
                      padding: EdgeInsets.zero,
                      constraints: const BoxConstraints(),
                      onPressed: () => setState(() => _errorBanner = null),
                    ),
                  ],
                ),
              ),
            ),
          ),

        // Chat Body
        Expanded(
          child: _loadingHistory
              ? const Center(
                  child:
                      CircularProgressIndicator(color: AppTheme.brandEmerald),
                )
              : _messages.isEmpty
                  ? _buildEmptyStarter(hPad)
                  : Center(
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(maxWidth: 920),
                        child: ListView.builder(
                          controller: _scrollCtrl,
                          padding: EdgeInsets.all(hPad),
                          itemCount: _messages.length + (_sending ? 1 : 0),
                          itemBuilder: (_, idx) {
                            if (_sending && idx == _messages.length) {
                              return _buildTypingBubble();
                            }
                            return _buildMessageBubble(_messages[idx]);
                          },
                        ),
                      ),
                    ),
        ),

        // Constrained Prompt Input Bar
        Container(
          width: double.infinity,
          decoration: const BoxDecoration(
            color: Colors.white,
            border: Border(top: BorderSide(color: AppTheme.brandBorder)),
          ),
          padding: EdgeInsets.fromLTRB(hPad, 10, hPad, 12),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 920),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Expanded(
                    child: TextField(
                      controller: _promptCtrl,
                      minLines: 1,
                      maxLines: 4,
                      maxLength: FieldConstraints.aiPromptMax,
                      textInputAction: TextInputAction.send,
                      onSubmitted: (_) => _sendMessage(),
                      decoration: const InputDecoration(
                        hintText:
                            'Ask about PPC, CrPC, tenancy, family law, tax, or consumer rights...',
                        counterText: '',
                        contentPadding:
                            EdgeInsets.symmetric(horizontal: 14, vertical: 11),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  ElevatedButton(
                    onPressed: _sending ? null : () => _sendMessage(),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.brandEmerald,
                      padding: const EdgeInsets.symmetric(
                          horizontal: 16, vertical: 13),
                    ),
                    child: _sending
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Colors.white,
                            ),
                          )
                        : const Icon(Icons.send_rounded, size: 19),
                  ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildEmptyStarter(double hPad) {
    return SingleChildScrollView(
      padding: EdgeInsets.all(hPad),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 820),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SectionHeaderBanner(
                icon: Icons.balance,
                title: 'LegalEase Statutory AI Assistant',
                subtitle:
                    'Ask any question about Pakistani laws in plain English or Roman Urdu. Responses cite relevant statutes and match verified advocates.',
              ),
              const SizedBox(height: 18),
              const Text(
                'Popular Legal Topics in Pakistan',
                style: TextStyle(
                  fontSize: 13.5,
                  fontWeight: FontWeight.w800,
                  color: AppTheme.brandNavy,
                ),
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: _quickPrompts.map((item) {
                  return ActionChip(
                    avatar: const Icon(Icons.gavel,
                        size: 15, color: AppTheme.brandEmerald),
                    label: Text(
                      item['label']!,
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: AppTheme.brandNavy,
                      ),
                    ),
                    backgroundColor: Colors.white,
                    side: const BorderSide(color: AppTheme.brandBorder),
                    onPressed: () => _sendMessage(item['prompt']!),
                  );
                }).toList(),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildTypingBubble() {
    return Align(
      alignment: Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: AppTheme.brandBorder),
        ),
        child: const Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            SizedBox(
              width: 14,
              height: 14,
              child: CircularProgressIndicator(
                strokeWidth: 2,
                color: AppTheme.brandEmerald,
              ),
            ),
            SizedBox(width: 10),
            Text(
              'Searching Pakistani statutes & drafting guidance...',
              style: TextStyle(fontSize: 12, color: AppTheme.brandSlate),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildMessageBubble(RagChatMessage msg) {
    final isUser = msg.role == 'user';
    return Align(
      alignment: isUser ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.only(bottom: 14),
        constraints: BoxConstraints(
          maxWidth: MediaQuery.sizeOf(context).width * 0.85,
        ),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: isUser ? AppTheme.brandNavy : Colors.white,
          borderRadius: BorderRadius.only(
            topLeft: const Radius.circular(14),
            topRight: const Radius.circular(14),
            bottomLeft: Radius.circular(isUser ? 14 : 4),
            bottomRight: Radius.circular(isUser ? 4 : 14),
          ),
          border: isUser ? null : Border.all(color: AppTheme.brandBorder),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  isUser ? Icons.person_outline : Icons.auto_awesome,
                  size: 13,
                  color: isUser ? AppTheme.brandEmerald : AppTheme.brandEmerald,
                ),
                const SizedBox(width: 5),
                Text(
                  isUser ? 'You' : 'LegalEase AI',
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                    color:
                        isUser ? AppTheme.brandEmerald : AppTheme.brandEmerald,
                  ),
                ),
                const Spacer(),
                if (!isUser)
                  InkWell(
                    onTap: () {
                      Clipboard.setData(ClipboardData(text: msg.content));
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text('Answer copied to clipboard'),
                          backgroundColor: AppTheme.brandEmerald,
                        ),
                      );
                    },
                    child: const Icon(Icons.copy,
                        size: 14, color: AppTheme.brandSlate),
                  ),
              ],
            ),
            const SizedBox(height: 6),
            SelectableText(
              msg.content,
              style: TextStyle(
                fontSize: 13,
                color: isUser ? Colors.white : AppTheme.brandNavy,
                height: 1.5,
              ),
            ),
            if (msg.sources.isNotEmpty) ...[
              const SizedBox(height: 10),
              const Divider(),
              const SizedBox(height: 6),
              const Text(
                'Cited Statutes & Sources',
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w800,
                  color: AppTheme.brandNavy,
                ),
              ),
              const SizedBox(height: 6),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: msg.sources
                    .take(5)
                    .map(
                      (s) => StatusBadge.emerald(
                        s.section != null && s.section!.isNotEmpty
                            ? '${s.title} (${s.section})'
                            : s.title,
                        icon: Icons.menu_book_outlined,
                      ),
                    )
                    .toList(),
              ),
            ],
            if (msg.recommendations.isNotEmpty) ...[
              const SizedBox(height: 10),
              const Divider(),
              const SizedBox(height: 6),
              const Text(
                'Recommended Verified Advocates',
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w800,
                  color: AppTheme.brandNavy,
                ),
              ),
              const SizedBox(height: 6),
              ...msg.recommendations.take(3).map(
                    (rec) => Container(
                      margin: const EdgeInsets.only(bottom: 6),
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: AppTheme.brandBackground,
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: AppTheme.brandBorder),
                      ),
                      child: Row(
                        children: [
                          const Icon(Icons.verified,
                              size: 16, color: AppTheme.brandEmerald),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  rec.fullName,
                                  style: const TextStyle(
                                    fontSize: 12.5,
                                    fontWeight: FontWeight.w700,
                                    color: AppTheme.brandNavy,
                                  ),
                                ),
                                Text(
                                  [
                                    if (rec.specialization != null)
                                      rec.specialization!,
                                    if (rec.city != null) rec.city!,
                                    if (rec.consultationFee != null)
                                      'PKR ${rec.consultationFee!.toStringAsFixed(0)}',
                                  ].join(' • '),
                                  style: const TextStyle(
                                    fontSize: 11,
                                    color: AppTheme.brandSlate,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          if (widget.onFindLawyers != null)
                            TextButton(
                              onPressed: widget.onFindLawyers,
                              child: const Text(
                                'Book',
                                style: TextStyle(
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w700,
                                  color: AppTheme.brandEmerald,
                                ),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
            ],
          ],
        ),
      ),
    );
  }
}
