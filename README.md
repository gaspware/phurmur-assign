# Assigned topics for Phurmur

Moderators share the work: a topic is given to one of them, who marks it as handled. An official extension for [Phurmur](https://github.com/gaspware/phurmur) 0.15 or newer, in English and Norwegian.

- Moderators take a topic themselves or give it to another, who gets a notification.
- Under **Moderation → Assigned** they see their own, everyone's, and what is handled. Lists of topics show who has each.
- Everything goes in the moderators' log.
- Members see nothing of this, unless you choose to show them who is looking at a topic.

Who can assign topics, and get them, is a permission under **Admin → Groups**. It can differ for each section.

## Installing

Install the zip from a release under **Admin → Extensions**, and turn it on. To make the zip yourself, run `npm run pack`.

## Working on it

There is nothing to build and there are no packages to install. The tests run in a real Phurmur, so put a copy of its repository beside this one, run `npm ci` there, and start PostgreSQL as its README says. Then run `npm test` here. `PHURMUR_DIR` is for a copy somewhere else.

A new version needs its number in `phurmur.json` and a tag such as `v1.0.1`, which makes the release. Never change a file in `migrations/` that has been released.

Licence: [MPL 2.0](LICENSE).
