import { PortalLayout } from "../components/PortalLayout.jsx";

function DeviceGuide({ id, icon, title, subtitle, children }) {
  return (
    <section
      className="notification-guide-card"
      id={id}
      tabIndex={-1}
      aria-labelledby={`${id}-title`}
    >
      <div className="notification-guide-device">
        <i className={`bi ${icon}`} aria-hidden="true" />
        <div>
          <h2 id={`${id}-title`}>{title}</h2>
          <p>{subtitle}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

export function NotificationGuidePage() {
  return (
    <PortalLayout
      eyebrow="Help & guides"
      title="Enable push notifications"
      subtitle="Get an alert on your phone, tablet or computer when a new enquiry arrives in Konnect Mailbox."
      className="notification-guide"
      headerActions={
        <a className="action-button" href="/clientportal/konnect">
          Open Konnect Mailbox
        </a>
      }
    >
      <div className="notification-guide-content">
        <section
          className="notification-guide-intro"
          aria-labelledby="notification-before-starting"
        >
          <h2 id="notification-before-starting">Before you start</h2>
          <p>
            Sign in to your own account and use an up-to-date browser in a
            normal browsing window. Enable notifications separately on each
            device and browser you want to use. You can close the mailbox tab
            after setup; delivery still depends on your browser, internet
            connection and device settings.
          </p>
          <p>
            Alerts tell you that a new message has arrived. They do not show the
            sender, subject or message text. Select an alert to open the
            enquiry; you may need to sign in again.
          </p>
        </section>

        <nav
          className="notification-guide-nav"
          aria-label="Choose your device or help topic"
        >
          <a href="#iphone-ipad">iPhone & iPad</a>
          <a href="#android">Android</a>
          <a href="#windows-chromebook">Windows & Chromebook</a>
          <a href="#mac">Mac</a>
          <a href="#notification-troubleshooting">Troubleshooting</a>
        </nav>

        <div className="notification-guide-devices">
          <DeviceGuide
            id="iphone-ipad"
            icon="bi-phone"
            title="iPhone & iPad"
            subtitle="Add Konnect to your Home Screen first"
          >
            <p className="notification-guide-note">
              Requires iOS or iPadOS 16.4 or later. Enable alerts from the Home
              Screen app, rather than a regular browser tab.
            </p>
            <ol>
              <li>
                Open this website in <strong>Safari</strong>, sign in, and open{" "}
                <a href="/clientportal/konnect">Konnect Mailbox</a>.
              </li>
              <li>
                Open <strong>Share</strong>. Depending on your Safari layout,
                this is in the page menu or available as the share icon.
              </li>
              <li>
                Select <strong>Add to Home Screen</strong>. If it is missing,
                look under <strong>Edit Actions</strong>. Leave{" "}
                <strong>Open as Web App</strong> on if shown, then select{" "}
                <strong>Add</strong>.
              </li>
              <li>
                Open the new <strong>Konnect</strong> icon from your Home
                Screen. Sign in again if asked.
              </li>
              <li>
                In the mailbox, select <strong>Notifications</strong>, then{" "}
                <strong>Enable notifications</strong>.
              </li>
              <li>
                Select <strong>Allow</strong> when your device asks for
                permission, then select <strong>Send test</strong> in Konnect.
              </li>
            </ol>
            <p>
              If alerts are blocked, check{" "}
              <strong>Settings &gt; Notifications &gt; Konnect</strong> (or the
              name you chose for the app) and turn on{" "}
              <strong>Allow Notifications</strong>.
            </p>
            <p className="notification-guide-source">
              <a href="https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios">
                Apple’s Home Screen instructions
              </a>
              {" · "}
              <a href="https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/">
                Supported iPhone and iPad versions
              </a>
            </p>
          </DeviceGuide>

          <DeviceGuide
            id="android"
            icon="bi-android2"
            title="Android phones & tablets"
            subtitle="Use Chrome"
          >
            <ol>
              <li>
                Open this website in <strong>Chrome</strong>, sign in, and open{" "}
                <a href="/clientportal/konnect">Konnect Mailbox</a>. If you
                followed a link inside an email or another app, open it in
                Chrome first.
              </li>
              <li>
                Select <strong>Notifications</strong>, then{" "}
                <strong>Enable notifications</strong>.
              </li>
              <li>
                Select <strong>Allow</strong> in Chrome’s permission request. If
                Chrome shows a quieter prompt near the address bar, open it and
                allow notifications.
              </li>
              <li>
                Select <strong>Send test</strong>. Check the notification shade
                by swiping down from the top of your screen.
              </li>
            </ol>
            <p>
              If blocked, open the site controls beside the web address, then
              <strong> Permissions &gt; Notifications</strong> and allow them.
              Also check your device’s{" "}
              <strong>Settings &gt; Notifications</strong> for Chrome. Names
              vary by phone. A Home Screen installation is optional on Android.
            </p>
            <p className="notification-guide-source">
              <a href="https://support.google.com/chrome/answer/3220216?co=GENIE.Platform%3DAndroid&hl=en">
                Google’s Android notification help
              </a>
            </p>
          </DeviceGuide>

          <DeviceGuide
            id="windows-chromebook"
            icon="bi-laptop"
            title="Windows & Chromebook"
            subtitle="Use Chrome, or Edge on Windows"
          >
            <ol>
              <li>
                Sign in to this website and open{" "}
                <a href="/clientportal/konnect">Konnect Mailbox</a>.
              </li>
              <li>
                Select <strong>Notifications &gt; Enable notifications</strong>,
                then choose <strong>Allow</strong> in your browser’s permission
                request.
              </li>
              <li>
                Select <strong>Send test</strong> and check your desktop
                notifications or notification centre.
              </li>
            </ol>
            <p>
              If blocked, select the site information icon beside the web
              address, open <strong>Site settings</strong> or{" "}
              <strong>Site permissions</strong>, and set{" "}
              <strong>Notifications</strong> to <strong>Allow</strong>. Reload
              Konnect and enable alerts again.
            </p>
            <p>
              On Windows, also check{" "}
              <strong>Settings &gt; System &gt; Notifications</strong> for your
              browser and check that Do not disturb is off when testing.
            </p>
            <p className="notification-guide-source">
              <a href="https://support.google.com/chrome/answer/114662">
                Chrome site permissions
              </a>
              {" · "}
              <a href="https://support.microsoft.com/en-us/edge/manage-website-notifications-in-microsoft-edge">
                Edge notification help
              </a>
            </p>
          </DeviceGuide>

          <DeviceGuide
            id="mac"
            icon="bi-display"
            title="Mac"
            subtitle="Use an up-to-date Safari or another supported browser"
          >
            <ol>
              <li>
                In <strong>Safari</strong>, sign in to this website and open{" "}
                <a href="/clientportal/konnect">Konnect Mailbox</a>.
              </li>
              <li>
                Select <strong>Notifications &gt; Enable notifications</strong>,
                then select <strong>Allow</strong> when Safari asks.
              </li>
              <li>
                Select <strong>Send test</strong> and check Notification Centre.
              </li>
            </ol>
            <p>
              If blocked, open{" "}
              <strong>
                Safari &gt; Settings &gt; Websites &gt; Notifications
              </strong>
              , find this website and choose <strong>Allow</strong>. If
              permission requests are disabled there, enable them, then return
              to Konnect and try again.
            </p>
            <p>
              Also check <strong>System Settings &gt; Notifications</strong> for
              the website or browser, and check Focus settings. You do not need
              to add Konnect to the Dock. For Chrome or Edge on a Mac, follow
              the browser steps in the Windows section above.
            </p>
            <p className="notification-guide-source">
              <a href="https://support.apple.com/guide/safari/customize-website-notifications-sfri40734/mac">
                Apple’s Safari notification help
              </a>
            </p>
          </DeviceGuide>
        </div>

        <section
          className="notification-guide-card"
          aria-labelledby="notification-firefox"
        >
          <h2 id="notification-firefox">Using Firefox on a computer?</h2>
          <p>
            Open Konnect in a normal Firefox window, select{" "}
            <strong>Notifications &gt; Enable notifications</strong>, accept the
            permission request, and select <strong>Send test</strong>. If
            blocked, open Firefox <strong>Settings</strong>, search for{" "}
            <strong>Notifications</strong>, and change this website’s permission
            to <strong>Allow</strong>. If your Firefox version does not support
            background delivery when fully closed, keep Firefox running; the
            mailbox tab can be closed.
          </p>
          <p className="notification-guide-source">
            <a href="https://support.mozilla.org/en-US/kb/push-notifications-firefox">
              Mozilla’s Firefox notification help
            </a>
          </p>
        </section>

        <section
          className="notification-guide-card"
          id="notification-troubleshooting"
          tabIndex={-1}
          aria-labelledby="notification-troubleshooting-title"
        >
          <h2 id="notification-troubleshooting-title">
            If you are not receiving alerts
          </h2>
          <p>
            Menu names can vary with your device and browser version. Start with
            the message shown in Konnect’s notification settings.
          </p>
          <div className="notification-guide-faq">
            <details>
              <summary>
                Notifications are blocked, or no permission prompt appears
              </summary>
              <p>
                Follow the permission steps for your device above, then reload
                Konnect and select <strong>Enable notifications</strong> again.
                Look for a notification icon or quiet prompt beside the address
                bar. Avoid private or Incognito windows. Work or school devices
                may need an administrator to allow notifications.
              </p>
            </details>
            <details>
              <summary>The test was sent, but I cannot see it</summary>
              <p>
                Check your notification centre and your device’s notification
                permissions. Focus, Do not disturb, battery restrictions or a
                paused browser can delay or hide alerts. Confirm you have an
                internet connection, reopen the browser or Home Screen app, and
                send another test. A sent test means the push service accepted
                it; your device still controls its display.
              </p>
            </details>
            <details>
              <summary>My device or browser is not supported</summary>
              <p>
                Update your browser and operating system. On iPhone or iPad,
                open Konnect from its Home Screen icon after installing it using
                the steps above. On other devices, try an up-to-date Chrome,
                Edge, Safari on Mac, or Firefox on a computer.
              </p>
            </details>
            <details>
              <summary>
                Konnect says notifications are not configured yet
              </summary>
              <p>
                Contact your portal administrator. This needs to be enabled for
                the service before you can turn it on for your device. Your
                enquiries still arrive in the mailbox.
              </p>
            </details>
            <details>
              <summary>
                Alerts stopped after clearing browser data or changing devices
              </summary>
              <p>
                Sign in and enable notifications again in the browser or Home
                Screen app you now use. A new device, browser profile or fresh
                installation needs its own setup. If Konnect reports an expired
                subscription, select <strong>Enable notifications</strong>{" "}
                again.
              </p>
            </details>
          </div>
        </section>

        <section
          className="notification-guide-card"
          aria-labelledby="notification-turn-off"
        >
          <h2 id="notification-turn-off">
            Turn off alerts or leave a shared device
          </h2>
          <p>
            In Konnect Mailbox on that device, select{" "}
            <strong>Notifications &gt; Disable notifications</strong>. Repeat in
            any other browser or device you want to stop using. Signing out
            alone leaves alerts enabled, so turn them off before leaving a
            shared device. You can also block notifications in the browser or
            device settings.
          </p>
          <p>
            Disabling alerts does not delete your messages or change delivery to
            your mailbox.
          </p>
          <a className="action-button" href="/clientportal/konnect">
            Open Konnect Mailbox
          </a>
        </section>
      </div>
    </PortalLayout>
  );
}
