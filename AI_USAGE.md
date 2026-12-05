### AI Usage Disclosure

# Project: Stockflow, Inventory & Order Management System
### AI tool: Claude (Anthropic), used through the chat interface

**Summary**

I used Claude as an AI coding assistant to help implement my project through a structured, nine-step roadmap. I reviewed the proposed code before implementation, made the key technical decisions, and manually tested each feature against a checklist before committing it to Git.

I remained actively involved throughout the process by reviewing the code, identifying errors and observed behavior, and correcting the AI's suggestions when they caused issues. Claude generate code but I review and maintained control over the architecture, technology choices, testing, and final decisions. The project was developed through an iterative, supervised workflow rather than unsupervised AI code generation.

1. Meaningful prompts used
   
   I am creating a Project stockflow where contain few module like Product, Order, Stock adjustment, Activity here is requirement and business logic . it will be step by step process.
2. we will use tailwind cdn entire project .generate ui with tailwind class
3. add reset button and with function that reset all state
4. give error state handle in storage and global state
5. change the ui on navbar and dashboard

### Examples of AI-generated and Modifications I made to AI-generated code.
```js
//before
export function logActivity(type, description) {
  const activities = load('activities');

  activities.unshift({          // newest first
    id: generateId('act'),
    type,
    description,
    timestamp: nowISO(),
  });

  save('activities', activities.slice(0, MAX_ENTRIES));
}
//after
export function logActivity(type, description) {
  try {
    const activities = load('activities');
    activities.unshift({ id: generateId('act'), type, description, timestamp: nowISO() });
    save('activities', activities.slice(0, MAX_ENTRIES));
  } catch (err) {
    console.warn('Activity could not be logged:', err);
  }
}

```

### 4. How I tested the generated code

I tested each step manually with a checklist before committing, and reported any problem back with the exact console behaviour.

### Business rules

**Rule 1:** created an order for 3 units of a product (stock 40) and checked Inventory showed 37, with an "Order" row in the stock history.

**Rule 2:** ordered more than the available stock (rejected, nothing changed); ordered one valid line plus one over-stock line (the whole order failed with no partial deduction).

**Rule 3:** cancelled an order and confirmed stock returned to its original value.

**Rule 4:** ran orders.cancelOrder(id) a second time from the DevTools console and confirmed it was rejected and stock did not increase again.

**Rule 5:** completed an order, then ran orders.updateOrderStatus(id, 'pending') from the console and confirmed it was rejected.

## Validation and stock

Submitted empty forms, duplicate SKUs, negative prices, decimal stock and quantities of 0, -3 and 2.5.
Decreased stock to exactly 0, beyond 0, and checked the live preview and error messages.

## Dashboard

Verified revenue by hand (for example 2 × $25.99 + $59 = $110.98), then cancelled the order and checked revenue, top sellers and counts changed correctly.

## Error handling

Corrupted data on purpose with 

```js
localStorage.setItem({'ioms_products', '{not valid json'})
```

 a wrong-shaped value, and negative stock.
Tried each recovery button (Try again, Download backup, Reset all data).
Simulated full storage by filling LocalStorage with dummy keys and confirmed errors appeared as toasts with no half-created orders.

### Responsive and UI

Resized the browser across the 1024px breakpoint and tested mobile width (sidebar, tables scrolling sideways, modals fitting the screen).
Checked loading skeletons, empty states, toasts and confirmation dialogs on every page.

### An example of an incorrect AI suggestion and how I handled it.
The problem

After adding the storage error handling, I simulated corruption:
```js
localStorage.setItem('ioms_products', '{not valid json')
```
Instead of the recovery screen I expected, the page was blank except for the navbar.

The new load() function was changed to throw a StorageError on corrupt data (the old version silently returned an empty list). But my main.js still contained test lines left over from an earlier

I remove the earlier code and added new function to main file. I also fix import file issue and mismatch the class and id name.
