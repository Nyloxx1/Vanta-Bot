import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { ITEMS } from './shop.js';
import { createMarketplaceListing, getMarketplaceListings, buyMarketplaceListing, cancelMarketplaceListing } from '../lib/store.js';

const itemChoices = ITEMS.map(item => ({ name: item.name + ' (' + item.rarity + ')', value: item.id }));

export const data = new SlashCommandBuilder()
  .setName('market')
  .setDescription('Buy and sell items with other members.')
  .addSubcommand(s => s.setName('create').setDescription('List an item from your inventory for sale.')
    .addStringOption(o => o.setName('item').setDescription('Item to sell').setRequired(true).addChoices(...itemChoices))
    .addIntegerOption(o => o.setName('quantity').setDescription('Quantity to list').setRequired(true).setMinValue(1).setMaxValue(100))
    .addIntegerOption(o => o.setName('price').setDescription('Total V-Coins price').setRequired(true).setMinValue(1).setMaxValue(1000000)))
  .addSubcommand(s => s.setName('browse').setDescription('Browse active marketplace listings.'))
  .addSubcommand(s => s.setName('buy').setDescription('Purchase an active listing.')
    .addStringOption(o => o.setName('listing_id').setDescription('Marketplace listing ID').setRequired(true).setMaxLength(16)))
  .addSubcommand(s => s.setName('cancel').setDescription('Cancel your listing and return its items.')
    .addStringOption(o => o.setName('listing_id').setDescription('Marketplace listing ID').setRequired(true).setMaxLength(16)));

function itemName(itemId) { return ITEMS.find(item => item.id === itemId)?.name || itemId; }

export async function execute(i) {
  if (!i.inGuild()) return i.reply({ content: 'The marketplace is only available inside a server.', ephemeral: true });
  const action = i.options.getSubcommand();
  if (action === 'create') {
    const result = await createMarketplaceListing({ guildId: i.guildId, sellerId: i.user.id, itemId: i.options.getString('item', true), quantity: i.options.getInteger('quantity', true), price: i.options.getInteger('price', true) });
    if (result.error === 'insufficient-items') return i.reply({ content: 'You only own **' + result.owned + '** of that item.', ephemeral: true });
    return i.reply({ content: '🏷️ Listing **' + result.listing.id + '** created. Your listed items are held in escrow until the listing is bought or cancelled.', ephemeral: true });
  }
  if (action === 'browse') {
    const listings = getMarketplaceListings(i.guildId);
    const description = listings.map(item => '**' + item.id + '** · ' + item.quantity + '× ' + itemName(item.itemId) + ' · **' + item.price.toLocaleString() + ' V-Coins** · Seller <@' + item.sellerId + '>').join('\n');
    return i.reply({ embeds: [new EmbedBuilder().setColor(0x8B5CF6).setTitle('VANTA Marketplace').setDescription(description || 'No active listings yet.').setFooter({ text: 'Buy with /market buy listing_id:<id>' })], ephemeral: true });
  }
  const listingId = i.options.getString('listing_id', true);
  if (action === 'buy') {
    const result = await buyMarketplaceListing(i.guildId, listingId, i.user.id);
    const messages = {
      'not-available': 'That listing is no longer available.',
      'own-listing': 'You cannot buy your own listing.',
      'insufficient-funds': 'You do not have enough V-Coins.',
      'limit-reached': 'A wallet or inventory limit would be exceeded.',
    };
    if (result.error) return i.reply({ content: messages[result.error] || 'The purchase could not be completed.', ephemeral: true });
    return i.reply({ content: '✅ Purchased **' + result.listing.quantity + '× ' + itemName(result.listing.itemId) + '** for **' + result.listing.price.toLocaleString() + ' V-Coins**. Your new balance is **' + result.buyerBalance.toLocaleString() + '**.', ephemeral: true });
  }
  const cancelled = await cancelMarketplaceListing(i.guildId, listingId, i.user.id);
  if (cancelled.error) return i.reply({ content: cancelled.error === 'not-owner' ? 'Only the seller can cancel this listing.' : 'That listing is no longer available.', ephemeral: true });
  return i.reply({ content: 'Listing cancelled. **' + cancelled.listing.quantity + '× ' + itemName(cancelled.listing.itemId) + '** returned to your inventory.', ephemeral: true });
}
