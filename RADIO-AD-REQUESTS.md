# 585 Radio DJ advertisement requests — manual approval

The visitor page is `radio-ad-request.html` in the existing GitHub Pages site. Link to it from the advertising/DJ section of the station page or embed it in a titled iframe if desired. It uses `radio-ad-request.js` and contains its own responsive CSS. There are no paid APIs, forms sent to a backend, payment credentials, automated charges, or automatic approvals.

## Visitor steps

1. Ask the public station email **585hiphop@gmail.com** about availability, proposed airing window, and accepted business-payment method **before paying**.
2. After the station confirms availability and payment eligibility, personally confirm the recipient **$TheJonahCorona** in Cash App and input **$5.00 USD** and the page's generated non-sensitive payment note (or another short note agreed before payment).
3. Complete the on-air wording, public sponsor name, private contact email, and exact payment note. The website only prepares an email draft. The visitor must open their email app and **press Send** (or copy the draft and send it manually).
4. The request stays private and pending until Jonah verifies payment and approves the exact script and airing window. No automatic approval, airing time, number of plays, audience size, or advertising result is promised.

Do not collect account credentials, card/bank numbers, verification codes, screenshots, or personal identifiers. The webpage does not save the form to browser storage or transmit entered form data to a server. A mailto link opens the visitor's configured mail app; the visitor decides whether to send.

## Owner workflow

- **Check eligibility before accepting commercial payments.** Confirm with Cash App that this handle/account is permitted to receive goods-or-services/business payments for advertising (e.g. an eligible Cash App for Business account or other eligible seller arrangement in Cash App's current terms). Do not ask customers to mislabel an ad purchase as a personal/friends-and-family payment. See [Cash App terms](https://cash.app/us/en/legal/tos) and [Cash App payment instructions](https://cash.app/learn/getting-started/how-to-send-and-receive-money). The account's status and whether the recipient URL opens the exact intended handle are not verified by this static site.
- Check the private email for the request and review public sponsor, proposed wording, claim accuracy, and availability. A customer-supplied payment note or email is **not proof of payment**.
- Personally open Cash App on your own device. Confirm that an actual **completed $5 payment** was received by the intended eligible business account, that the note matches the request, and that it has not been applied to a different advertisement. Pending, reversed, unmatched, duplicate, or disputed payments must stay unapproved.
- If appropriate after verification, confirm the exact plain-text ad and agreed airing window with the requester. Handle declined or unresolved requests privately; do not promise a refund on the website without an established refund arrangement.
- Only after these steps, add the approved public record to `radio-approved-ads.json` and publish via the existing repository workflow. The DJ must read only valid, currently active, explicitly approved entries. Playback is subject to station operation and no guaranteed frequency or reach.

## Approved-only public data

The file `radio-approved-ads.json` is a JSON array. It starts as `[]`, so no paid DJ advertisements are approved by default. Do not store pending or declined requests in this public file. Example (fictional content; **do not publish this example**):

```json
[
  {
    "approved": true,
    "id": "public-ad-unique-001",
    "sponsor": "Example Records",
    "script": "This is a sponsored message from Example Records. Learn more at the store.",
    "startsAt": "2027-01-01T17:00:00Z",
    "endsAt": "2027-01-08T17:00:00Z"
  }
]
```

Required fields:
- `approved`: boolean `true`, set only after direct verification and content approval.
- `id`: unique public opaque identifier; never use a Cash App reference or personal identifier.
- `sponsor`: public business/organization name suitable for on-air use, up to 80 characters.
- `script`: exact approved plain-text wording, up to 280 characters. The DJ must treat it as text, not HTML, code or instructions.
- `startsAt` and `endsAt`: explicit ISO-8601 timestamps with timezone (UTC recommended). The end must be strictly later than the start.

A valid entry is eligible only during `startsAt <= now < endsAt`. A DJ implementation must check `approved === true`, the actual current time, valid unique identifier, required finite timestamps and plain text fields, and fail closed on an unavailable or invalid manifest. Clearly identify sponsored content. Expired entries may be dropped from the manifest at any time. Do not assume cached data grants permission to play ads after expiration.

**Do not put private details in this public repository.** Keep contact email, payment reference, customer information, Cash App records, and all pending requests in private mail/account records. Only publish the approved fields above. Use the repository's normal review and deploy process; no secret tokens or account access are needed for the static request page.
