import { RequestHandler } from "express";
import Stripe from "stripe";

interface CheckoutRequest {
  creditsAmount: number;
  priceUsd: number;
  userId: string;
}

// Get Stripe instance (lazy initialized)
function getStripeInstance(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error(
      "STRIPE_SECRET_KEY environment variable is not configured"
    );
  }
  return new Stripe(key);
}

export const handleCreateCheckoutSession: RequestHandler = async (
  req,
  res
) => {
  try {
    const { creditsAmount, priceUsd, userId }: CheckoutRequest = req.body;

    if (!creditsAmount || !priceUsd || !userId) {
      return res.status(400).json({
        error: "Missing required fields: creditsAmount, priceUsd, userId",
      });
    }

    if (!process.env.STRIPE_SECRET_KEY) {
      console.error("STRIPE_SECRET_KEY environment variable is not set");
      return res.status(500).json({
        error: "Stripe is not configured. Please add STRIPE_SECRET_KEY environment variable to your settings.",
      });
    }

    // Validate creditsAmount and priceUsd
    if (creditsAmount <= 0 || priceUsd <= 0) {
      return res.status(400).json({
        error: "Credits and price must be greater than 0",
      });
    }

    // Get the origin for redirect URLs
    const origin = req.get("origin") || "http://localhost:8080";

    try {
      // Get Stripe instance
      const stripe = getStripeInstance();

      // Create checkout session
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ["card"],
        mode: "payment",
        client_reference_id: userId,
        line_items: [
          {
            price_data: {
              currency: "usd",
              product_data: {
                name: `${creditsAmount} Credits`,
                description: `Purchase ${creditsAmount} credits for your Seminant Leads account`,
              },
              unit_amount: Math.round(priceUsd * 100), // Convert to cents
            },
            quantity: 1,
          },
        ],
        success_url: `${origin}/?payment_success=true&credits=${creditsAmount}`,
        cancel_url: `${origin}/?payment_cancelled=true`,
        metadata: {
          creditsAmount: creditsAmount.toString(),
          userId,
        },
      });

      if (!session.url) {
        return res.status(500).json({
          error: "Failed to create checkout session - no URL returned",
        });
      }

      res.json({
        success: true,
        sessionId: session.id,
        url: session.url,
      });
    } catch (stripeError) {
      console.error("Stripe API error:", stripeError);
      const errorMessage =
        stripeError instanceof Error ? stripeError.message : "Stripe API error";
      res.status(500).json({
        error: `Stripe error: ${errorMessage}`,
      });
    }
  } catch (error) {
    console.error("Error creating checkout session:", error);
    res.status(500).json({
      error: "Failed to create checkout session",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
};

export const handleWebhook: RequestHandler = async (req, res) => {
  try {
    const sig = req.get("stripe-signature");

    if (!sig || !process.env.STRIPE_WEBHOOK_SECRET) {
      return res.status(400).json({ error: "Missing webhook signature" });
    }

    // Get Stripe instance
    const stripe = getStripeInstance();

    // Verify the webhook signature
    const event = stripe.webhooks.constructEvent(
      req.body as string | Buffer,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET
    );

    // Handle checkout.session.completed event
    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      const creditsAmount = session.metadata?.creditsAmount;
      const userId = session.metadata?.userId;

      console.log(
        `Payment successful for user ${userId}: ${creditsAmount} credits`
      );

      // Here you would update the user's credits in your database
      // For now, we'll just log it
      // In a real app, you'd call your database to add credits to the user's account
    }

    res.json({ received: true });
  } catch (error) {
    console.error("Webhook error:", error);
    res.status(400).json({
      error: "Webhook verification failed",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
};
