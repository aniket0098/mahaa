/**
 * Candidate shell — the authenticated tab navigator for candidates.
 *
 * The tabs come from `@/config/navConfig`, so the visible navigation and the
 * route inventory can never disagree (asserted in `routeTree.test.ts`).
 *
 * Candidate and employer are **separate route trees** (`(candidate)` and
 * `(employer)`), which is what keeps the two sets from mixing: there is no
 * shared tab bar to leak a foreign screen into, and a candidate deep-linking
 * into `/employer/*` is bounced by `useRoleGuard` before any screen renders.
 *
 * The tab bar is 64px, safe-area padded, and the active tab is signalled by the
 * filled icon plus a semibold label — never by colour alone.
 */

import { Redirect, Tabs } from 'expo-router';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/AppIcon';
import { useRoleGuard } from '@/auth/RoleGuard';
import { CANDIDATE_TABS, detailScreensForRole, screenNameForPath } from '@/config/navConfig';
import { CandidateTabBar } from '@/features/navigation/CandidateTabBar';
import { OnboardingStateUnavailable } from '@/features/onboarding/OnboardingStateUnavailable';
import { Sidebar } from '@/features/navigation/Sidebar';
import { SidebarProvider } from '@/features/navigation/SidebarContext';
import { colors, layout, typography } from '@/theme/tokens';

const TAB_BAR_PADDING_TOP = 6;

export default function CandidateLayout() {
  const guard = useRoleGuard({ allow: 'candidate' });
  const insets = useSafeAreaInsets();

  if (guard.kind === 'loading') return null;
  if (guard.kind === 'retry') return <OnboardingStateUnavailable onRetry={guard.onRetry} />;
  // `needs-onboarding` lands here too: the wizard is outside this tree, so a user
  // who has not finished it is bounced out rather than shown a candidate dashboard
  // built from an empty profile.
  if (guard.kind !== 'ready') return <Redirect href={guard.redirect as never} />;

  return (
    <SidebarProvider>
      <Tabs
        tabBar={(props) => {
          // The Learning Hub owns its own bottom bar under `/learn`. Rendering
          // the candidate bar here too would stack two bars on screen, so it
          // steps aside while any hub section is focused. Android Back still
          // walks the hub sections first (backBehavior="history"), then leaves
          // the hub for whichever candidate tab opened it.
          if (props.state.routes[props.state.index]?.name === 'learn') return null;
          return <CandidateTabBar {...props} />;
        }}
        /*
         * Detail routes (skills, settings, notifications, …) are hidden tabs, not
         * stack pushes, so the tab navigator decides where Back lands. The default
         * (`firstRoute`) sent every Back to Home; `history` returns to the tab the
         * user actually came from, which is the parent a profile section has.
         */
        backBehavior="history"
        screenOptions={{
          headerShown: false,
          /*
           * The bar is `position: 'absolute'`, so on Android 15+ (edge-to-edge)
           * it sits *behind* the open keyboard rather than above it. Hiding it
           * while the keyboard is up is what keeps the conversation composer's
           * keyboard-mode padding honest: the row keeps only its own spacing
           * because nothing else occupies the bottom of the window then. The
           * same keyboard events drive the hide as drive the composer's lift,
           * so the bar and the row can never disagree.
           */
          tabBarHideOnKeyboard: true,
          tabBarActiveTintColor: colors.colorPrimary,
          tabBarInactiveTintColor: colors.colorTextTertiary,
          tabBarStyle: [styles.tabBar, { height: layout.bottomNavHeight + insets.bottom }],
          tabBarLabelStyle: styles.tabLabel,
          sceneStyle: { backgroundColor: colors.colorBgPage },
        }}>
        {CANDIDATE_TABS.map((tab) => (
          <Tabs.Screen
            key={tab.name}
            // Route name, resolved from the declared path in one place: the
            // candidate tree happens to make the logical and route names equal,
            // but the employer tree does not, and hard-coding one of the two is
            // how a whole tab bar ends up declaring screens that do not exist.
            name={screenNameForPath(tab.path)}
            options={{
              title: tab.label,
              tabBarAccessibilityLabel: tab.label,
              tabBarIcon: ({ color }) => (
                <AppIcon
                  name={tab.icon}
                  size={24}
                  color={typeof color === 'string' ? color : colors.colorTextSecondary}
                />
              ),
            }}
          />
        ))}

        {/*
          expo-router injects EVERY route it discovers under a `Tabs` layout into
          the tab navigator, and `href: null` is the only way to keep one out of
          the bar. Declared implicitly, the candidate detail screens
          would each add a tab item and the bar would widen past the documented five.
          They stay navigable — `href: null` hides the button, it does not unregister the route.
        */}
        {detailScreensForRole('candidate').map((route) => (
          <Tabs.Screen key={`detail:${route.name}`} name={route.name} options={{ href: null }} />
        ))}
      </Tabs>
      <Sidebar />
    </SidebarProvider>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: colors.colorBgSurface,
    borderTopColor: colors.colorBorder,
    paddingTop: TAB_BAR_PADDING_TOP,
  },
  tabLabel: {
    fontSize: typography.fontSizeCaption,
    fontWeight: typography.fontWeightSemibold,
  },
});
