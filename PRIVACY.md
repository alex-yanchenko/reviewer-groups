# Privacy policy

Reviewer Groups is a Chrome extension that helps you request reviews on GitHub pull requests. This policy describes every piece of data it touches.

## What it stores

- **Your groups**: each group's name, the GitHub logins or `org/team` slugs you put in it, and, if you set them, the repository patterns it belongs to (such as `acme/billing-*`) and how many of its members to ask, plus the order of the groups, overall and for each repository you arranged them on (the repository's `owner/name` and the groups' ids). Stored with `chrome.storage.sync`, so Chrome syncs it across browsers signed in to the same Chrome profile. Nothing else is stored there.
- **What you ticked on each pull request, and what happened there**: the groups and people you ticked but did not request yet, and the message about the last request you made on that pull request (who was requested, who was skipped, and who Remove would take off), each kept under the pull request's `owner/name#number`. Also **a group you are editing**, and **open review request counts**: the number of open pull requests GitHub shows awaiting each person's review, for people in your groups or on the open pull request. Stored with `chrome.storage.session`, so they survive the popup closing. Chrome deletes them when the browser quits.
- **The last reviewer list read for each pull request**: the logins, display names, avatar addresses and review states (requested, approved, commented, changes requested) GitHub listed for the pull request the last time you opened the popup on it, with whether each is a team, is already requested and can be requested, so the popup can show them at once while it reads the page again. Never a typed search. Stored with `chrome.storage.session` for the 20 pull requests you opened most recently, each kept for at most four hours, and deleted when the browser quits.
- **People the extension has shown you**: the login, display name, avatar address and person-or-team flag of everyone GitHub listed as a reviewer while you used the extension, plus the logins it found no longer exist on GitHub. Stored with `chrome.storage.local`, on this computer only and not synced, so you can build groups when no pull request is open. Removing the extension deletes it.
- **When each person was last asked**: a time per login, written when a review request you made through the extension is confirmed, used to take turns when a group asks only some of its members. Stored with `chrome.storage.local`, on this computer only. Removing the extension deletes it.
- **The repositories the popup was opened on**: the `owner/name` of the repository of each pull request you open the popup on, the last 20, newest first. The group editor offers them as suggestions for "Show first on". Stored with `chrome.storage.local`, on this computer only and not synced. Removing the extension deletes it.
- **The popup tab you used last** (Groups or People), so the popup opens on it. Stored with `chrome.storage.local`, on this computer only.
- **Exported files**: when you export your groups on the extension's options page, it saves a `groups.json` file where you choose. Importing reads only the file you pick.

## What it reads

When you click the extension's icon on a GitHub pull request, it reads the list of people GitHub offers as reviewers for that pull request (logins, display names, avatars, and whether each is already requested), and the pull request's Conversation page for its Reviewers box, the reviews already left and its author. It reads that page again just before sending a request, to skip anyone who reviewed in the meantime. To show how many reviews someone already has waiting, it runs GitHub's own pull request search for that person's open review requests and reads only the count. When a request includes someone GitHub does not offer as a reviewer, it also asks github.com whether that person's or team's profile page still exists, to tell you when a login has been renamed or removed. It reads all of this from github.com, inside the tab you have open, using the GitHub session you are already signed in with. It reads nothing on any other page, and nothing at all until you click its icon.

## What it sends

- To GitHub: the review requests you ask for, sent from your tab to github.com the same way GitHub's own Reviewers box sends them, with the session you are signed in with.
- To anyone else: nothing. The extension has no server, no analytics, no tracking and no third-party code. It never asks for or stores a GitHub token or password.

The popup shows reviewers' avatars, which your browser loads from GitHub's avatar host (`avatars.githubusercontent.com`).

## Permissions

- `storage`: to keep your groups, their order, your unsent ticks and the last request's message on each pull request.
- `activeTab` and `scripting`: to run its script in the current tab, and only after you click the extension's icon. It has no standing access to github.com or any other site.

## Contact

Questions or problems: open an issue at https://github.com/alex-yanchenko/reviewer-groups/issues.
