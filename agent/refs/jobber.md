# Jobber forms

Pair the standard website build with its own Vitris admin using the admin harness's `jobber-connect` plan/apply command. Configure the two public Jobber form links in that installation's Settings → Jobber forms. Staff continue using Jobber for scheduling and enquiries. The native Vitris scheduling module is independent.

Install website harness 1.7.0 or later and admin runtime 1.12.0 or later for this integration. Use the installed admin CLI for pairing. The website compiler can be upgraded independently of the client admin.

The optional website configuration below illustrates the shape of `launch.json.jobber`. Include the placement routes the business needs. The admin command prepares both. Replace the example identity with the exact client installation and configure its public website origin in `launch.json.publicOrigin`.

```json
{
  "version": 1,
  "apiOrigin": "https://admin.example.test",
  "installationId": "example-installation",
  "siteId": "example",
  "routes": { "booking": "/book-estimate", "quote": "/request-a-quote" },
  "contactPath": "/contact"
}
```

Link the site's service calls to action to the selected routes. The compiler generates a page for each new route. To keep an authored page's existing layout, place exactly one empty `<div data-vitris-jobber></div>` in the page body. Use an existing website page for the contact fallback. Preview and test on the paired exact website origin. Keep payment or Client Hub login links separate from public booking and request forms.

The website fetches fresh public placement settings without cookies. When the placement is active it renders Jobber's form and a direct Jobber fallback link. When paused, unpaired, or unable to retrieve settings, it shows the business contact option. Include the admin origin in the website's connection policy and `https://clienthub.getjobber.com` in frame and connection policies if the installation sets a custom Content Security Policy. Only supported public Jobber form URLs can be configured. A contact form in the existing website remains independent of this provider.
