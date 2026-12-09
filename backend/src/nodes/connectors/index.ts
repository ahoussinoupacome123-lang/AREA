// The registration list (ENG-EXT). Adding a service = one new file in this
// folder + one line here. Nothing outside `connectors/` changes.
import { Connector } from '../node.types';
import { discord } from './discord.connector';
import { github } from './github.connector';
import { google } from './google.connector';
import { notion } from './notion.connector';
import { timer } from './timer.connector';

export { CONDITIONS } from './conditions';

export const CONNECTORS: Connector[] = [google, github, discord, notion, timer];
