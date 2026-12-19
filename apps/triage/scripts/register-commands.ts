import process from "node:process";

const required = (name: string) => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set`);
  }
  return value;
};

const res = await fetch(
  `https://discord.com/api/v10/applications/${required("DISCORD_APPLICATION_ID")}/guilds/${required("DISCORD_GUILD_ID")}/commands`,
  {
    body: JSON.stringify([
      {
        description: "このアラートの調査に追加で質問する",
        name: "ask",
        options: [{ description: "聞きたいこと", name: "question", required: true, type: 3 }],
        type: 1,
      },
    ]),
    headers: {
      Authorization: `Bot ${required("DISCORD_BOT_TOKEN")}`,
      "Content-Type": "application/json",
    },
    method: "PUT",
  },
);
if (!res.ok) {
  throw new Error(`Failed to register commands: ${res.status} ${await res.text()}`);
}
process.stdout.write("registered /ask\n");
