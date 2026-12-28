# Contributing

Thanks for helping. Bug reports, ideas and pull requests are all welcome.

## Never share an export

An Instagram export holds private messages, logins and phone numbers, yours and other people's. Don't attach one to an
issue or a pull request, and black out names in screenshots. If a file isn't read correctly, describe its shape with
made-up values instead:

```json
{ "string_list_data": [{ "value": "someone", "timestamp": 1700000000 }] }
```

## Report a bug

[Open an issue](https://github.com/nandhu-44/myigstats/issues) with what you did, what you expected, what happened, and
your browser. Say whether it also happens in the [demo](https://myigstats.vercel.app/demo).

For a security problem, use **Report a vulnerability** in the repository's Security tab if it's there. If not, open an
issue that only asks for a private way to get in touch, without the details.

## Change the code

```bash
npm install
npm run dev      # http://localhost:3000, and /demo has sample data
npm test
npm run build
```

- Exports must stay in the browser. Nothing in one may be sent anywhere without the person asking for it.
- Test data has to be made up. `src/lib/demo.js` builds the sample export.
- Check your change on a phone-sized screen, in light and dark.
- Instagram changes its files often, so handle a missing or renamed one without breaking the rest.
- For anything big, open an issue first so we can agree on it.
