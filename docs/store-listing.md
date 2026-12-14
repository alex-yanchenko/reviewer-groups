# Chrome Web Store listing

Text and answers for the Chrome Web Store developer dashboard, kept here so every release submits the same thing.

## Store listing

**Name:** Reviewer Groups

**Summary** (132 characters max): Request GitHub pull request reviews from several people at once, and save them as groups. No token, no setup.

**Category:** Developer Tools

**Language:** English

**Description:**

Request reviews on a GitHub pull request from saved groups of people.

Save the people you ask often as groups. On any tab of a pull request, click the toolbar icon, then a group's send button: that group is requested. Each group says what is new on the pull request, such as "2 reviewed" or "On it", so you see at a glance which groups still add someone.

Tick several groups, or people on the People tab, and request everyone once. The People tab lists everyone GitHub lets you request there, with avatars, teams, who is already requested, who already reviewed, and how many open review requests each has. Search finds anyone who can review, not only GitHub's suggestions.

- People who already reviewed are never re-requested by accident: members of a ticked group who reviewed are skipped unless you tick a re-request box, approvers separately, and a person you tick by name on the People tab is re-requested, with the footer naming them first.
- Groups linked to the pull request's repository sit in their own section, in an order you drag per repository.
- Have a group ask only some of its members, picking those with the fewest open review requests.
- After each request it says who was requested and who was skipped, with Remove for the people you just added.
- Export your groups to a file and import them on another computer.
- No token and no setup: it uses the GitHub session you are already signed in with.
- It works only in the tab you click it on, and only after you click it. It has no standing access to any site.
- No servers, no analytics, no tracking. Your groups sync through your Chrome profile.
- Open source: https://github.com/alex-yanchenko/reviewer-groups

**Screenshots** (1280×800): `docs/screenshots/pick.png`, `groups.png`, `search.png`, `save.png`

**Small promo tile** (440×280): `docs/screenshots/promo.png`

**Marquee promo tile** (1400×560): `docs/screenshots/marquee.png`

**Store icon** (128×128): `public/icons/icon-128.png`

## Privacy practices

**Single purpose:** Request reviews on the GitHub pull request in the current tab from people and saved groups of people.

**Permission justifications:**

- `storage`: Saves the user's reviewer groups (names, GitHub logins, linked repositories, how many to ask, and their order on each repository) with chrome.storage.sync; the groups and people ticked on each pull request, the last request's outcome on each pull request, recent open review request counts and the last reviewer list read for each pull request (logins, names, avatar addresses, review states) with chrome.storage.session; and the reviewers GitHub has listed (login, name, avatar address), when each was last asked and the popup tab used last with chrome.storage.local, so groups can be built when no pull request is open and requests rotate between people.
- `activeTab`: Gives the extension access to the GitHub pull request in the current tab only after the user clicks its icon, so it needs no standing access to github.com.
- `scripting`: Runs the extension's own script in that tab to read GitHub's reviewer list and send the review request with the user's GitHub session.

**Remote code:** No. All code ships in the package.

**Data usage:**

- Personally identifiable information: yes. The extension stores the GitHub logins the user adds to groups, and the logins, display names and avatar addresses of reviewers GitHub has listed. They stay in the user's Chrome storage and are sent only to github.com, as part of the review requests the user makes.
- Website content: yes. It reads the list of reviewers GitHub offers on the open pull request and the reviews already left there to show them in the popup, the number of open pull requests waiting on a person's review from GitHub's search, and whether a profile page still exists to flag renamed or removed logins.
- No other category applies.

**Certifications:** the data is not sold to third parties, not used or transferred for purposes unrelated to the single purpose, and not used to determine creditworthiness or for lending.

**Privacy policy URL:** https://github.com/alex-yanchenko/reviewer-groups/blob/main/PRIVACY.md
