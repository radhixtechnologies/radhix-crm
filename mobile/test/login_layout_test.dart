import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:radhix_crm/providers/auth_provider.dart';
import 'package:radhix_crm/ui/auth/login_screen.dart';

void main() {
  for (final width in [320.0, 390.0, 768.0]) {
    testWidgets('Sign-in form at width $width', (tester) async {
      tester.view.physicalSize = Size(width, 800);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(ChangeNotifierProvider(
        create: (_) => AuthProvider(),
        child: const MaterialApp(home: LoginScreen()),
      ));
      await tester.pumpAndSettle();
      final code = find.byWidgetPredicate((widget) =>
          widget is TextField &&
          (widget.autofillHints?.contains(AutofillHints.oneTimeCode) ?? false));
      expect(code, findsOneWidget);
      await tester.ensureVisible(code);
      await tester.enterText(code, '012345');
      expect(find.text('012345'), findsOneWidget);
      expect(find.text('Sign In'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }
}
